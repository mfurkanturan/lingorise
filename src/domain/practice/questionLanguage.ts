import { getCurriculumTopic } from "../learning/curriculum";
import { MeaningMatchQuestion } from "../models/content";
import { Locale } from "../models/locale";

/** Present the canonical item before choosing a direction or sampling answer options. */
export function questionLanguage(q: MeaningMatchQuestion, language: Locale): MeaningMatchQuestion {
  if (language !== "en" || q.inEnglish) return q;
  const meaning = q.definitionEn?.trim();
  if (!meaning) throw new Error("Missing English definition for " + q.id);
  return {
    ...q, inEnglish: true, meaning, answer: meaning, prompt: q.word, wrongOptions: [], options: undefined,
    topic: getCurriculumTopic(q.topicId ?? "")?.titleEn ?? q.level,
    hint: undefined, contextNote: undefined, exampleTranslation: undefined,
  };
}
