import { MeaningMatchQuestion } from "../models/content";
import { englishAnswer, wordPair } from "./questionForms";

function shuffle<T>(items: T[], random: () => number) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

const key = (text: string) => text.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

const qualifiedPairs = new Set(["he/she", "husband/wife", "month/moon", "client/customer"]);

function senses(meaning: string) {
  return key(meaning).replace(/\([^)]*\)/g, "").split(/[,;/]/).map(s => s.trim()).filter(Boolean);
}

/** Carry sense overlap into the definition pool without retaining Turkish display text. */
export function indexSenses(questions: MeaningMatchQuestion[]) {
  const index = new Map<string, string[]>();
  const keys = (q: MeaningMatchQuestion) => senses(q.meaning).map(part => q.level + ":" + part);
  for (const q of questions) {
    for (const token of keys(q)) {
      const ids = index.get(token) ?? [];
      ids.push(q.id);
      index.set(token, ids);
    }
  }
  return (q: MeaningMatchQuestion) => keys(q).flatMap(token => index.get(token) ?? []).filter(id => id !== q.id);
}

function conflicts(question: MeaningMatchQuestion) {
  const pair = wordPair(question);
  const parts = senses(pair.meaning);
  return (other: MeaningMatchQuestion) => {
    if (key(other.word) === key(pair.word) || key(other.meaning) === key(pair.meaning)) return true;
    if (question.inEnglish) {
      const shared = question.overlappingIds?.includes(other.id);
      const qualified = qualifiedPairs.has([pair.word, other.word].sort().join("/"));
      return shared && (!qualified || question.mode === "FILL_BLANK");
    }
    if (!senses(other.meaning).some(part => parts.includes(part))) return false;
    if (question.mode === "FILL_BLANK") return true;
    const left = pair.meaning.match(/\([^)]+\)/)?.[0];
    const right = other.meaning.match(/\([^)]+\)/)?.[0];
    return !(left && right && left !== right && qualifiedPairs.has([pair.word, other.word].sort().join("/")));
  };
}

/** Exclude every translation of this prompt, including other senses in the level. */
function decoyTiers(question: MeaningMatchQuestion, levelPool: MeaningMatchQuestion[]) {
  const reverse = englishAnswer(question);
  const ambiguous = conflicts(question);
  const blocked = new Set([key(question.meaning), ""]);
  const tiers: string[][] = [[], [], []];
  for (const other of levelPool) {
    if (other.level !== question.level) continue;
    const answer = reverse ? other.word : other.meaning;
    if (!answer) continue;
    if (other.id === question.id || ambiguous(other)) {
      blocked.add(key(answer));
      continue;
    }
    const sameGroup = question.semanticGroup && other.semanticGroup === question.semanticGroup;
    const sameClass = question.partOfSpeech && other.partOfSpeech === question.partOfSpeech;
    tiers[sameGroup ? 0 : sameClass ? 1 : 2].push(answer);
  }
  return { tiers, blocked };
}

function restoreChoices(saved: readonly string[], correct: string, blocked: Set<string>) {
  const choices: string[] = [];
  for (const option of saved) {
    if (option === correct && !choices.includes(correct)) choices.push(correct);
    if (blocked.has(key(option)) || (choices.length >= 3 && !choices.includes(correct))) continue;
    choices.push(option);
    blocked.add(key(option));
  }
  if (!choices.includes(correct)) choices.push(correct);
  return choices;
}

/** Reuse saved choices in their displayed order. Fill missing legacy slots from the level. */
export function randomizeDistractors(
  question: MeaningMatchQuestion,
  levelPool: MeaningMatchQuestion[],
  random: () => number = Math.random,
  saved: readonly string[] = [],
): MeaningMatchQuestion {
  const { tiers, blocked } = decoyTiers(question, levelPool);
  const correct = question.meaning;
  const choices = restoreChoices(saved, correct, blocked);
  function add(option: string) {
    const normalized = key(option);
    if (choices.length >= 4 || blocked.has(normalized)) return;
    choices.push(option);
    blocked.add(normalized);
  }
  for (const tier of tiers) {
    if (choices.length === 4) break;
    for (const candidate of shuffle(tier, random)) {
      add(candidate);
      if (choices.length === 4) break;
    }
  }
  if (choices.length < 4 && !englishAnswer(question)) {
    for (const option of question.wrongOptions) add(option);
  }
  const options = saved.length >= 2 ? choices : shuffle(choices, random);
  return { ...question, options, wrongOptions: options.filter(option => option !== correct) };
}
