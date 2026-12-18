import {
  EditorialReviewRole, MeaningMatchQuestion
} from "../models/content";
import { auditEditorialQuestions } from "./legacy";
import { ItemDoDValidationResult } from "./types";

const REQUIRED_REVIEW_ROLES: EditorialReviewRole[] = [
  "english_usage_editor", "turkish_translation_editor", "cefr_curriculum_expert", "final_decider",
];

const isBlank = (value: string | undefined): boolean => !value || value.trim().length === 0;
const normaliseWords = (value: string): string => value.toLowerCase().replace(/[^a-z0-9 ]/g, " ");

function checkCoreFields(question: MeaningMatchQuestion, failures: string[]) {
  // 1. Example sentence & translation
  if (isBlank(question.exampleSentence)) {
    failures.push("exampleSentence is missing or empty");
  }
  if (isBlank(question.exampleTranslation)) {
    failures.push("exampleTranslation is missing or empty");
  }

  // 2. IPA phonetic
  if (!question.phonetic || !/^\/?[a-zA-Z0-9ˈˌːæɑɔəɛɪʊʌθðʃʒŋʔ:. -]+\/?$/.test(question.phonetic.trim())) {
    failures.push("phonetic is missing or not a valid IPA transcription");
  }

  // 3. Unique senseId
  if (isBlank(question.senseId)) {
    failures.push("senseId is missing");
  }
}

function checkCollocation(question: MeaningMatchQuestion, failures: string[]) {
  // 4. Collocation
  if (!question.collocation || isBlank(question.collocation)) {
    failures.push("collocation is missing");
    return;
  }
  const colWords = normaliseWords(question.collocation).trim().split(/\s+/).filter(Boolean);
  const exampleNorm = normaliseWords(question.exampleSentence || "");
  const promptNorm = normaliseWords(question.productionPrompt || "");
  const appearsInExample = colWords.every((w) => exampleNorm.includes(w));
  const appearsInPrompt = colWords.every((w) => promptNorm.includes(w));
  if (!appearsInExample && !appearsInPrompt) {
    failures.push("collocation does not appear in example sentence or production prompt");
  }
}

function checkProductionPrompt(question: MeaningMatchQuestion, failures: string[]) {
  // 5. Production prompt enforces target
  if (!question.productionPrompt || isBlank(question.productionPrompt)) {
    failures.push("productionPrompt is missing");
    return;
  }
  const promptLower = question.productionPrompt.toLowerCase();
  const targetLower = question.word.toLowerCase();
  const hasTargetMention =
    promptLower.includes(targetLower) ||
    promptLower.includes(`"${targetLower}"`) ||
    promptLower.includes(`'${targetLower}'`);
  if (!hasTargetMention) {
    failures.push("productionPrompt does not enforce the target word/phrase");
  }
}

function checkDistractors(question: MeaningMatchQuestion, failures: string[]) {
  // 6. Exactly 2 distractors with different values
  if (!question.wrongOptions || question.wrongOptions.length !== 2) {
    failures.push("exactly 2 distractors required");
  } else if (new Set(question.wrongOptions).size !== 2 || question.wrongOptions.includes(question.meaning)) {
    failures.push("distractors must be distinct and cannot equal the correct meaning");
  }
}

function checkReviewerApprovals(question: MeaningMatchQuestion, failures: string[]) {
  // 8. Editorial review evidence
  const records = question.editorialReviews || [];
  const approvedRoles = records
    .filter((r) => r.decision === "approved" && r.reviewerId && r.reviewedAt)
    .map((r) => r.role);
  const missingRoles = REQUIRED_REVIEW_ROLES.filter((role) => !approvedRoles.includes(role));
  if (missingRoles.length > 0) {
    failures.push(`missing human reviewer approvals for: ${missingRoles.join(", ")}`);
  }
}

export function validateItemDefinitionOfDone(question: MeaningMatchQuestion): ItemDoDValidationResult {
  const failures: string[] = [];
  checkCoreFields(question, failures);
  checkCollocation(question, failures);
  checkProductionPrompt(question, failures);
  checkDistractors(question, failures);

  // 7. Automated audit errors must be 0
  const audit = auditEditorialQuestions([question]);
  if (audit.errors.length > 0) {
    failures.push(...audit.errors);
  }

  checkReviewerApprovals(question, failures);

  return {
    passed: failures.length === 0,
    failures,
  };
}
