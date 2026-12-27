import { MeaningMatchQuestion } from "../domain/models/content";
import { ActiveSessionState, UserData } from "../domain/models/user";
import { randomizeDistractors } from "../domain/practice/distractors";
import { presentQuestion, QuestionForm } from "../domain/practice/questionForms";
import { createMeaningCatalogue } from "./meaningCatalogue";
import { QuestionCatalogue } from "./catalogue";

function storedForm(saved: string[], question: MeaningMatchQuestion): QuestionForm {
  const tag = saved[4]?.replace(/^EN:/, "");
  if (tag === "MANUAL_REVERSE") return "PICK_THE_WORD";
  if (tag === "MEANING_MATCH" || tag === "PICK_THE_WORD" || tag === "FILL_BLANK" || tag === "SUPPORTED") {
    return tag;
  }
  // Older sessions saved only reverse choices. Forward sessions had no saved order.
  return saved.includes(question.word) ? "PICK_THE_WORD" : "MEANING_MATCH";
}

function restoreQuestion(
  question: MeaningMatchQuestion, stored: ActiveSessionState, catalogue: QuestionCatalogue, random: () => number,
) {
  const saved = stored.reversedOptions?.[question.id] ?? [];
  const presented = presentQuestion(question, storedForm(saved, question));
  presented.manualReverse = saved[4]?.replace(/^EN:/, "") === "MANUAL_REVERSE" ||
    (saved.length < 5 && presented.mode === "PICK_THE_WORD");
  const picked = stored.questionIds[stored.currentIndex] === question.id ? stored.pickedAnswer : null;
  const pool = catalogue.getQuestionsByLevel(question.level);
  // Old reverse sessions could mix levels. Retain the learner's actual pick,
  // but replace unrelated decoys from the old session with same-level words.
  const choices = saved.length === 5 ? saved.slice(0, 4) : saved.filter(option => pool.some(q => q.word === option));
  if (picked && !choices.includes(picked) && choices.length < 4) choices.push(picked);
  return randomizeDistractors(presented, pool, random, choices);
}

/** Translate saved forward choices by id. Reverse and blank answers are already English words. */
function switchLanguage(stored: ActiveSessionState, source: QuestionCatalogue, view: QuestionCatalogue) {
  let pickedAnswer = stored.pickedAnswer;
  const entries = stored.questionIds.map((id, index) => {
    const q = source.getQuestionById(id);
    const saved = stored.reversedOptions?.[id] ?? [];
    if (!q || Boolean(saved[4]?.startsWith("EN:")) === (source !== view)) return [id, saved];
    const form = storedForm(saved, q);
    if (form === "PICK_THE_WORD" || form === "FILL_BLANK") return [id, saved];
    const pool = source.getQuestionsByLevel(q.level);
    const translate = (answer: string) => {
      const matches = (item: MeaningMatchQuestion) =>
        (source === view ? item.definitionEn : item.meaning) === answer;
      const original = matches(q) ? q : pool.find(matches);
      return original && view.getQuestionById(original.id)?.meaning;
    };
    if (index === stored.currentIndex && pickedAnswer) pickedAnswer = translate(pickedAnswer) ?? null;
    return [id, saved.length ? [...saved.slice(0, 4).map(option => translate(option) ?? ""), saved[4]] : []];
  });
  return { ...stored, pickedAnswer, reversedOptions: Object.fromEntries(entries) };
}

export function restoreSession(userData: UserData, catalogue: QuestionCatalogue, random: () => number = () => 0.5) {
  const stored = userData.activeSession;
  if (!stored || (stored.catalogVersion && stored.catalogVersion !== catalogue.CONTENT_VERSION)) {
    return { restored: null, questions: [], hasRestorableSession: false };
  }
  const view = createMeaningCatalogue(catalogue)(userData.meaningLanguage);
  const restored = switchLanguage(stored, catalogue, view);
  const questions = restored.questionIds.map(id => view.getQuestionById(id))
    .filter((question): question is MeaningMatchQuestion => question !== undefined)
    .map(question => restoreQuestion(question, restored, view, random));
  restored.currentIndex = Math.max(0, Math.min(restored.currentIndex, questions.length - 1));
  const current = questions[restored.currentIndex];
  if (current && restored.pickedAnswer && !current.options?.includes(restored.pickedAnswer)) {
    restored.pickedAnswer = restored.submitted ? current.wrongOptions[0] : null;
  }
  return { restored, questions, hasRestorableSession: questions.length > 0 };
}

type RunningSession = Omit<ActiveSessionState, "questionIds" | "reversedOptions"> & {
  questions: MeaningMatchQuestion[];
};

function formTag(q: MeaningMatchQuestion) {
  const form = q.manualReverse ? "MANUAL_REVERSE" : q.supported ? "SUPPORTED" : q.mode;
  return q.inEnglish ? "EN:" + form : form;
}

/** Freeze each form alongside its choices. Progress may already include the submitted answer at restore time. */
export function buildActiveSession(state: RunningSession): ActiveSessionState {
  const { questions, ...rest } = state;
  return {
    ...rest,
    questionIds: questions.map(question => question.id),
    reversedOptions: Object.fromEntries(questions
      .filter(q => q.options?.length === 4)
      .map(q => [q.id, [...q.options!, formTag(q)]])),
  };
}

/** Stable text for a stored session: keys sorted, unset keys dropped, list order kept; no session is "null". */
function canonicalSession(value: unknown): string {
  const sorted = (item: object) => Object.fromEntries(Object.entries(item)
    .filter(([, field]) => field !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)));
  return JSON.stringify(value ?? null, (_key, item: unknown) =>
    item && typeof item === "object" && !Array.isArray(item) ? sorted(item) : item);
}

/** True when two stored sessions hold the same data, whatever their key order. */
type StoredSession = ActiveSessionState | null | undefined;
export function sameSession(a: StoredSession, b: StoredSession): boolean {
  return canonicalSession(a) === canonicalSession(b);
}

/**
 * Whether `next` answers the question the stored session is on, and that
 * question is not answered yet. A replayed or late answer (a double tap, a
 * delayed check after leaving or moving on, a restored answered question) is not.
 */
export function answersOpenQuestion(
  stored: ActiveSessionState | null | undefined, next: ActiveSessionState, questionId: string,
): boolean {
  if (!stored?.sessionId || stored.sessionId !== next.sessionId) return false;
  return stored.currentIndex === next.currentIndex && stored.questionIds[stored.currentIndex] === questionId &&
    stored.submitted !== true;
}
