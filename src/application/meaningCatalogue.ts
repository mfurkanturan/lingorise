import { indexSenses } from "../domain/practice/distractors";
import { Locale } from "../domain/models/locale";
import { questionLanguage } from "../domain/practice/questionLanguage";
import { createQuestionCatalogue, QuestionCatalogue } from "./catalogue";

/** Remote-only words without a reviewed definition cannot enter an English session. */
export function createMeaningCatalogue(source: QuestionCatalogue) {
  let previous: ReturnType<QuestionCatalogue["getAllQuestions"]> | undefined;
  let english: QuestionCatalogue;
  return (language: Locale) => {
    if (language !== "en") return source;
    const active = source.getAllQuestions();
    if (active !== previous) {
      const overlaps = indexSenses(active);
      const questions = active.filter(q => q.definitionEn?.trim()).map(q =>
        questionLanguage({ ...q, overlappingIds: overlaps(q) }, language));
      english = {
        ...createQuestionCatalogue(questions, source.CONTENT_VERSION),
        isLevelReady: source.isLevelReady, isLevelEditoriallyApproved: source.isLevelEditoriallyApproved,
      };
      previous = active;
    }
    return english;
  };
}
