import { MeaningMatchQuestion } from "../models/content";
import { LearningItemProgress } from "../models/user";

export type QuestionForm = "MEANING_MATCH" | "PICK_THE_WORD" | "FILL_BLANK" | "SUPPORTED";

/** Repetitions reset on a miss and only grow on a spaced recall. */
export function formFor(item?: LearningItemProgress): QuestionForm {
  if ((item?.consecutiveWrongCount ?? 0) >= 3) return "SUPPORTED";
  if (!item?.attempts || item.consecutiveWrongCount) return "MEANING_MATCH";
  return (["MEANING_MATCH", "PICK_THE_WORD", "FILL_BLANK"] as const)[item.repetitions % 3];
}

export function englishAnswer(q: MeaningMatchQuestion) {
  return q.mode === "PICK_THE_WORD" || q.mode === "FILL_BLANK";
}

export function canRevealEnglish(q: MeaningMatchQuestion, submitted: boolean) {
  return submitted || !englishAnswer(q);
}

/** Canonical identity for history, speech and writing, independent of the displayed prompt. */
export function wordPair(q: MeaningMatchQuestion) {
  const word = q.word || q.prompt || "";
  const meaning = q.meaning || q.answer || "";
  return englishAnswer(q) ? { word: meaning, meaning: word } : { word, meaning };
}

export function blankSentence(word: string, sentence?: string): string | undefined {
  if (!sentence || !word.trim()) return undefined;
  const escaped = word.trim().replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
  const pattern = new RegExp("(^|[^\\p{L}\\p{N}_])(" + escaped + ")(?=$|[^\\p{L}\\p{N}_])", "giu");
  let occurrences = 0;
  const masked = sentence.replace(pattern, (_, prefix: string) => {
    occurrences++;
    return prefix + "____";
  });
  return occurrences === 1 ? masked : undefined;
}

/** Keep the meaning in word for both English-answer forms. Only prompt contains the blank. */
export function presentQuestion(q: MeaningMatchQuestion, form: QuestionForm): MeaningMatchQuestion {
  const { word, meaning } = wordPair(q);
  if (form === "MEANING_MATCH" || form === "SUPPORTED") {
    return { ...q, mode: "MEANING_MATCH", word, prompt: word, meaning, answer: meaning, supported: form === "SUPPORTED" };
  }
  const translation = q.inEnglish ? meaning : q.exampleTranslation;
  const blank = form === "FILL_BLANK" && translation?.trim() && blankSentence(word, q.exampleSentence);
  return {
    ...q, mode: blank ? "FILL_BLANK" : "PICK_THE_WORD", supported: false,
    exampleTranslation: blank ? translation : q.exampleTranslation,
    word: meaning, prompt: blank || meaning, meaning: word, answer: word,
  };
}
