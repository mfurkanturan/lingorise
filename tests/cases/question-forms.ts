import { createQuestionCatalogue } from "../../src/application/catalogue";
import { createLearningCatalogue } from "../../src/application/learningCatalogue";
import { createSessionBuilder } from "../../src/application/sessionBuilder";
import { createSessionCommands } from "../../src/application/sessionCommands";
import { buildActiveSession, restoreSession } from "../../src/application/sessionRestoration";
import { LESSON_CATALOGUE } from "../../src/content/lessonCatalogue";
import { createLearningItem } from "../../src/domain/learning/mastery";
import { MeaningMatchQuestion } from "../../src/domain/models/content";
import { LessonCatalogue, LessonQuestion } from "../../src/domain/models/lessons";
import { UserData } from "../../src/domain/models/user";
import { applyPracticeAnswer, calculatePracticeAnswerXp } from "../../src/domain/practice/answer";
import { blankSentence, canRevealEnglish, formFor, presentQuestion, wordPair } from "../../src/domain/practice/questionForms";
import { randomizeDistractors } from "../../src/domain/practice/distractors";
import { DEFAULT_USER_DATA, normalizeUserData } from "../../src/domain/user/normalization";
import { assert } from "../support/assertions";
import { allQuestions, CONTENT_VERSION } from "../support/bundledCatalogue";

const now = Date.UTC(2026, 11, 20);
const catalogue = createQuestionCatalogue(allQuestions, CONTENT_VERSION);
const random = { next: () => 0.37 };
const sessions = createSessionBuilder(catalogue, random, { now: () => now });
const learning = createLearningCatalogue(catalogue, random);
const item = (repetitions: number, misses = 0) => ({
  ...createLearningItem(), attempts: repetitions + misses, repetitions, correctCount: repetitions,
  wrongCount: misses, consecutiveWrongCount: misses, nextReviewAt: now,
});
const progress = (count: number, misses = 0) =>
  Object.fromEntries(allQuestions.map(q => [q.id, item(count, misses)]));
const norm = (s: string) => s.trim().toLowerCase();
const pool = new Map(allQuestions.map(q => [q.level, catalogue.getQuestionsByLevel(q.level)]));

function validOptions(q: MeaningMatchQuestion, original: MeaningMatchQuestion) {
  const reverse = q.mode !== "MEANING_MATCH";
  const options = q.options ?? [];
  const level = pool.get(original.level)!;
  const right = reverse ? original.word : original.meaning;
  const source = (other: MeaningMatchQuestion) => reverse ? other.meaning : other.word;
  const choice = (other: MeaningMatchQuestion) => reverse ? other.word : other.meaning;
  const alternatives = level.filter(other => norm(source(other)) === norm(source(original))).map(choice).map(norm);
  return q.meaning === right && q.answer === right && options.length === 4 && new Set(options.map(norm)).size === 4 &&
    options.filter(option => option === right).length === 1 && q.wrongOptions.length === 3 &&
    q.wrongOptions.every(option => options.includes(option) && !alternatives.includes(norm(option)) &&
      level.some(other => choice(other) === option));
}

function roundTrip(questions: MeaningMatchQuestion[]) {
  const saved = buildActiveSession({
    questions, currentIndex: 0, sessionMode: "PRACTICE", startedAt: now, catalogVersion: CONTENT_VERSION,
    pickedAnswer: questions[0].meaning, submitted: true, writingOffer: { questionId: questions[0].id, status: "open" },
    answers: [{ questionId: questions[0].id, isCorrect: true, xpEarned: 5 }],
  });
  const data = normalizeUserData({ ...DEFAULT_USER_DATA, activeSession: saved, learningProgress: progress(4) });
  const result = restoreSession(data, catalogue, () => 0.98);
  const restored = result.restored;
  return restored?.submitted === true && restored.pickedAnswer === questions[0].meaning && restored.answers[0].xpEarned === 5 &&
    restored.writingOffer?.status === "open" && result.questions.length === questions.length &&
    result.questions.every((q, i) => q.id === questions[i].id && q.mode === questions[i].mode &&
      q.prompt === questions[i].prompt && q.supported === questions[i].supported &&
      JSON.stringify(q.options) === JSON.stringify(questions[i].options));
}

const commands = createSessionCommands(sessions, learning, () => {}, () => progress(1));
for (const [count, misses, expected] of [
  [0, 0, "MEANING_MATCH"], [1, 0, "PICK_THE_WORD"], [2, 0, "FILL_BLANK"],
  [0, 1, "MEANING_MATCH"], [0, 3, "SUPPORTED"],
] as const) {
  const questions = sessions.prepareQuestions(allQuestions, progress(count, misses));
  assert(questions.length === 1105 && questions.every((q, i) => validOptions(q, allQuestions[i])),
    expected + " has four distinct, unambiguous level choices across the catalogue");
  assert(questions.every((q, i) => {
    const original = allQuestions[i];
    if (expected === "SUPPORTED") return q.supported && q.mode === "MEANING_MATCH" && q.hint && q.exampleSentence;
    if (expected !== "FILL_BLANK") return q.mode === expected && !q.supported;
    const blank = blankSentence(original.word, original.exampleSentence);
    return blank ? q.mode === "FILL_BLANK" && q.prompt === blank && q.exampleTranslation === original.exampleTranslation
      : q.mode === "PICK_THE_WORD" && q.prompt === original.meaning;
  }), "Every question follows its recall record for " + expected);
  if (expected === "FILL_BLANK") {
    assert(questions.filter(q => q.mode === expected).length === 1048, "1048 single whole-word blanks and 57 fallbacks");
  }
  assert(questions.every(q => canRevealEnglish(q, false) === (q.mode === "MEANING_MATCH") && canRevealEnglish(q, true)),
    expected + " gates speech and phonetics until the English answer is submitted");
  assert(roundTrip(questions), expected + " restores the exact form, order, writing offer and submitted answer");
  assert(questions.every((q, i) => {
    const original = allQuestions[i];
    const before: UserData = { ...DEFAULT_USER_DATA, learningProgress: { [q.id]: item(count, misses) } };
    const answer = { question: q, picked: q.meaning, xpReward: q.xp };
    const after = applyPracticeAnswer(before, answer, { now, random: random.next });
    return q.id === original.id && wordPair(q).word === original.word && after.lastCompletedWord?.word === original.word &&
      after.lastCompletedWord.meaning === original.meaning && after.learningProgress[q.id].correctCount === count + 1 &&
      after.xp === calculatePracticeAnswerXp(before, answer, now) && after.practiceHistory[0].correct === 1;
  }), expected + " keeps English identity, recall, XP and history on every item");
}
assert([3, 4, 5].map(count => formFor(item(count))).join() === "MEANING_MATCH,PICK_THE_WORD,FILL_BLANK",
  "Forms continue rotating after mastery");
assert(!blankSentence("cat", "The cats scatter.") && !blankSentence("cat", "Cat, cat!") &&
  blankSentence("get up", "I GET UP early.") === "I ____ early." && blankSentence("a.b", "a.b!") === "____!",
  "Blanking respects boundaries, repeated words, case, phrases and literal punctuation");
const sample = allQuestions[0];
const manual = commands.practice({ ...DEFAULT_USER_DATA, learningProgress: progress(2) }, [sample], true)!;
assert(manual[0].mode === "PICK_THE_WORD" && validOptions(manual[0], sample) && roundTrip(manual),
  "Manual reverse overrides rotation and restores even for a one-word session");
for (const set of [commands.exam("A1"), commands.checkpoint("A1", sample.topicId!)]) {
  assert(Boolean(set?.length) && set!.every(q => q.mode === "PICK_THE_WORD" && validOptions(q, catalogue.getQuestionById(q.id)!)),
    "Assessment questions use the recall form and full level choices");
}

for (const sessionMode of ["PRACTICE", "EXAM", "CHECKPOINT"] as const) {
  for (const reverse of [false, true]) {
    const oldOptions = [sample.word, allQuestions[1].word, "absent-from-level"];
    const pickedAnswer = reverse ? oldOptions[1] : sample.wrongOptions[0];
    const legacy = normalizeUserData({ activeSession: {
      questionIds: [sample.id], sessionMode, currentIndex: 0, startedAt: now, answers: [],
      reversedOptions: reverse ? { [sample.id]: oldOptions } : undefined, pickedAnswer,
    } });
    const [restored] = restoreSession(legacy, catalogue).questions;
    assert(restored.options?.length === 4 && restored.options.includes(pickedAnswer) && !restored.options.includes("absent-from-level") &&
      restored.mode === (reverse ? "PICK_THE_WORD" : "MEANING_MATCH"),
      sessionMode + " upgrades legacy choices without losing the selection");
  }
}

function quizzes(lessons: LessonCatalogue): Pick<LessonQuestion, "options" | "answer">[] {
  return [
    ...Object.values(lessons.skillLessons).flatMap(level =>
      [...level.grammar, ...level.listening].flatMap(lesson => lesson.questions)),
    ...lessons.everydayUnits.flatMap(unit => [unit.wordCheck, unit.listening, unit.reading]),
    ...lessons.readingNotes,
  ];
}
const prepared = quizzes(LESSON_CATALOGUE);
const correct = ["They are my friends.", "am", "Ada walks.", "He watches TV every evening.", "Her brother",
  "A restaurant table", "By car", "The rain", "We went yesterday.", "They didn’t visit us.",
  "This ticket is more expensive than that one.", "busier", "To move their meeting later", "Catch the next train",
  "The reading room is still closed", "At the library", "from", "Ben", "Your student card", "please",
  "The coffee machine is broken", "Tea and toast", "opposite", "To reach the station", "Through the door beside the café",
  "The meeting place", "The west gate"];
assert(prepared.length === 27 && prepared.every((q, i) => q.options.length === 4 &&
  q.options[q.answer].en === correct[i] && new Set(q.options.map(o => norm(o.en))).size === 4 && new Set(q.options.map(o => norm(o.tr))).size === 4),
  "All bilingual lesson quizzes have four choices and keep the original correct answer");

const target: MeaningMatchQuestion = {
  ...sample, id: "target", word: "goal", meaning: "hedef", semanticGroup: "group", partOfSpeech: "noun",
};
const candidates: MeaningMatchQuestion[] = [
  { ...target, id: "same-word", meaning: "amaç" },
  { ...target, id: "same-meaning", word: "aim" },
  { ...target, id: "a", word: "run", meaning: "koşmak", partOfSpeech: "verb" },
  { ...target, id: "b", word: "jump", meaning: "atlamak", partOfSpeech: "verb" },
  { ...target, id: "c", word: "pen", meaning: "kalem", semanticGroup: "other" },
  { ...target, id: "d", word: "go", meaning: "gitmek", semanticGroup: "other", partOfSpeech: "verb" },
  { ...target, id: "e", word: "wrong level", meaning: "diğer seviye", level: "C1" },
  { ...target, id: "f", word: " RUN ", meaning: " KOŞMAK " },
];
for (const form of ["MEANING_MATCH", "PICK_THE_WORD"] as const) {
  const q = randomizeDistractors(presentQuestion(target, form), candidates, random.next);
  const expected = form === "MEANING_MATCH" ? ["koşmak", "atlamak", "kalem"] : ["run", "jump", "pen"];
  assert(q.wrongOptions.length === 3 && expected.every(value => q.wrongOptions.map(norm).includes(value)),
    form + " takes group before word class, excluding duplicate, ambiguous and other-level choices");
}
const reloaded = normalizeUserData({ ...DEFAULT_USER_DATA, learningProgress: { [sample.id]: item(0, 3) } });
assert(formFor(reloaded.learningProgress[sample.id]) === "SUPPORTED", "A three-miss streak survives profile reload");

const storedManual = buildActiveSession({ questions: manual, currentIndex: 0, sessionMode: "PRACTICE",
  startedAt: now, answers: [], submitted: true, pickedAnswer: manual[0].wrongOptions[0] });
const resumedManual = restoreSession(normalizeUserData({ activeSession: storedManual }), catalogue).questions;
for (const q of [manual[0], resumedManual[0]]) {
  const retry = sessions.retryQuestion(q, { [q.id]: item(0, 1) });
  assert(retry.mode === "PICK_THE_WORD" && retry.meaning === sample.word, "Live and restored manual retries stay reverse");
}
const parts = (s: string) => norm(s).replace(/\(.*?\)/g, "").split(/[,;/]/).map(v => v.trim()).filter(Boolean);
let overlaps = 0;
for (const q of allQuestions) {
  const meanings = parts(q.meaning);
  for (const other of pool.get(q.level)!) {
    if (q.id === other.id || !parts(other.meaning).some(m => meanings.includes(m))) continue;
    overlaps++;
    const qualified = ["he/she", "husband/wife", "month/moon", "client/customer"].includes([q.word, other.word].sort().join("/"));
    for (const form of ["MEANING_MATCH", "PICK_THE_WORD", "FILL_BLANK"] as const) {
      const prompt = presentQuestion(q, form);
      const candidate = form === "MEANING_MATCH" ? other.meaning : other.word;
      const result = randomizeDistractors(prompt, pool.get(q.level)!, random.next, [candidate]);
      assert(result.wrongOptions.includes(candidate) === (qualified && prompt.mode !== "FILL_BLANK"),
        q.word + "/" + other.word + " respects sense overlap in " + prompt.mode);
    }
  }
}
assert(overlaps >= 36, "Checks at least 18 ambiguous pairs in both directions");
