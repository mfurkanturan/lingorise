import { MeaningMatchQuestion } from "../models/content";

export interface CatalogueValidationResult {
  valid: boolean;
  duplicateIds: string[];
  invalidQuestions: string[];
}

function hasLearningMetadata(question: MeaningMatchQuestion): boolean {
  return Boolean(
    question.partOfSpeech && question.exampleSentence && question.exampleTranslation &&
    question.contextNote && question.pronunciation && question.hint
  );
}

function isStructurallyValid(question: MeaningMatchQuestion): boolean {
  const answer = question.meaning || question.answer;
  const word = question.word || question.prompt;
  const options = question.options || [answer, ...question.wrongOptions];
  return Boolean(word && answer) && options.includes(answer) && options.length >= 2 && hasLearningMetadata(question);
}

/** Validates the minimum structural guarantees required by the bundled question dataset. */
export function validateQuestionCatalogue(questions: MeaningMatchQuestion[]): CatalogueValidationResult {
  const seenIds = new Set<string>();
  const duplicateIds: string[] = [];
  const invalidQuestions: string[] = [];

  for (const question of questions) {
    if (seenIds.has(question.id)) duplicateIds.push(question.id);
    seenIds.add(question.id);

    if (!isStructurallyValid(question)) {
      invalidQuestions.push(question.id);
    }
  }

  return { valid: duplicateIds.length === 0 && invalidQuestions.length === 0, duplicateIds, invalidQuestions };
}
