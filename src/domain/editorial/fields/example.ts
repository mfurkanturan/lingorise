import {
  MeaningMatchQuestion
} from "../../models/content";
import { checkTargetInExample } from "../shared";
import { CatalogueAuditContext } from "../types";


import { FindingReporter } from "../types";

function hasIncompatibleSlot(question: MeaningMatchQuestion, example: string): boolean {
  const lowerEx = example.toLowerCase();
  const nounOnlyFrame = /^the report uses\b/.test(lowerEx) || /^the specialist presentation addressed\b/.test(lowerEx);
  return nounOnlyFrame && question.partOfSpeech !== "noun";
}

function checkSupportVocabulary(question: MeaningMatchQuestion, example: string, flagFinding: FindingReporter) {
  // A1 overly advanced support vocabulary check
  if (question.level === "A1") {
    const advancedSupportWords =
      /\b(vibrant|essential nutrients|photosynthesis|sophisticated|environmental|memorable|professional)\b/i;
    if (advancedSupportWords.test(example) || advancedSupportWords.test(question.contextNote || "")) {
      flagFinding("P2", "exampleSentence", "A1 sentence or note contains overly advanced support vocabulary");
    }
  } else if (question.level === "A2") {
    const b2AcademicWords = /\b(sophisticated|environmental)\b/i;
    const targetLower = question.word.toLowerCase();
    const targetIsAcademic = targetLower.includes("environmental") || targetLower.includes("sophisticated");
    if (b2AcademicWords.test(example) && !targetIsAcademic) {
      flagFinding("P2", "exampleSentence", "A2 sentence contains overly advanced support vocabulary");
    }
  }
}

function checkPresentExample(
  question: MeaningMatchQuestion,
  example: string,
  flagFinding: FindingReporter,
  context?: CatalogueAuditContext,
) {
  // Artificial numbered markers
  if (/\bin case\s+\d+\b/i.test(example) || /\breview panel\s+\d+\b/i.test(example)) {
    flagFinding("P0", "exampleSentence", "example contains artificial numbered context marker");
  }

  // Incompatible grammatical slot
  if (hasIncompatibleSlot(question, example)) {
    flagFinding("P0", "exampleSentence", "example places target in an incompatible grammatical slot");
  }

  // Target word presence
  if (!checkTargetInExample(question.word, example, question.learningItemKind)) {
    flagFinding("P0", "exampleSentence", "example does not contain target word or valid inflected form");
  }

  // Template repetition
  if (context?.templateExampleIds?.has(question.id)) {
    flagFinding("P1", "exampleSentence", "example belongs to repeated sentence template skeleton");
  }

  // Double punctuation styling
  if (/\.\.$|\?\?|!!/.test(example)) {
    flagFinding("P3", "exampleSentence", "example sentence terminal punctuation style suggestion");
  }

  checkSupportVocabulary(question, example, flagFinding);
}

export function validateExample(
  question: MeaningMatchQuestion,
  flagFinding: FindingReporter,
  context?: CatalogueAuditContext,
  _informational: string[] = [],
) {
  // 16. exampleSentence
  const example = (question.exampleSentence || "").trim();
  if (!example) {
    flagFinding("P0", "exampleSentence", "exampleSentence missing or empty");
  } else {
    checkPresentExample(question, example, flagFinding, context);
  }
}
