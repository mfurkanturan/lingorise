import { MeaningMatchQuestion } from "../domain/models/content";
import { ActiveSessionState, UserData } from "../domain/models/user";
import { randomizeDistractors } from "../domain/practice/distractors";
import { presentQuestion, QuestionForm } from "../domain/practice/questionForms";
import { QuestionCatalogue } from "./catalogue";

function storedForm(saved: string[], question: MeaningMatchQuestion): QuestionForm {
  const tag = saved[4];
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
  const picked = stored.questionIds[stored.currentIndex] === question.id ? stored.pickedAnswer : null;
  const pool = catalogue.getQuestionsByLevel(question.level);
  // Old reverse sessions could mix levels. Retain the learner's actual pick,
  // but replace unrelated decoys from the old session with same-level words.
  const choices = saved.length === 5 ? saved.slice(0, 4) : saved.filter(option => pool.some(q => q.word === option));
  if (picked && !choices.includes(picked) && choices.length < 4) choices.push(picked);
  return randomizeDistractors(presented, pool, random, choices);
}

export function restoreSession(userData: UserData, catalogue: QuestionCatalogue, random: () => number = () => 0.5) {
  const stored = userData.activeSession || null;
  const matchesCatalogue = !stored?.catalogVersion || stored.catalogVersion === catalogue.CONTENT_VERSION;
  const restored = stored && matchesCatalogue ? stored : null;
  const questions = restored ? restored.questionIds.map(id => catalogue.getQuestionById(id))
    .filter((question): question is MeaningMatchQuestion => question !== undefined)
    .map(question => restoreQuestion(question, restored, catalogue, random)) : [];
  return { restored, questions, hasRestorableSession: questions.length > 0 && !!restored };
}

type RunningSession = Omit<ActiveSessionState, "questionIds" | "reversedOptions"> & {
  questions: MeaningMatchQuestion[];
};

/** Freeze each form alongside its choices. Progress may already include the submitted answer at restore time. */
export function buildActiveSession(state: RunningSession): ActiveSessionState {
  const { questions, ...rest } = state;
  return {
    ...rest,
    questionIds: questions.map(question => question.id),
    reversedOptions: Object.fromEntries(questions
      .filter(q => q.options?.length === 4)
      .map(q => [q.id, [...q.options!, q.supported ? "SUPPORTED" : q.mode]])),
  };
}
