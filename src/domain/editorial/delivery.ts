import {
  MeaningMatchQuestion
} from "../models/content";
import { auditEditorialQuestions } from "./legacy";

function itemFields(question: MeaningMatchQuestion): string[] {
  return [
    `itemId: ${question.id}`,
    `level: ${question.level}`,
    `topic: ${question.topic}`,
    `word: ${question.word}`,
    `meaning: ${question.meaning}`,
    `partOfSpeech: ${question.partOfSpeech || ""}`,
    `senseId: ${question.senseId || ""}`,
    `exampleSentence: ${question.exampleSentence || ""}`,
    `exampleTranslation: ${question.exampleTranslation || ""}`,
    `phonetic: ${question.phonetic || ""}`,
    `collocation: ${question.collocation || ""}`,
    `productionPrompt: ${question.productionPrompt || ""}`,
    `wrongOptions: ${(question.wrongOptions || []).join(" | ")}`,
    `register: ${question.register || ""}`,
    `cefr: ${question.cefr || question.level}`,
    `source: ${question.source || ""}`,
  ];
}

function reviewStatus(question: MeaningMatchQuestion, role: string): string {
  const records = question.editorialReviews || [];
  const decision = records.find((r) => r.role === role)?.decision || "pending";
  return decision === "approved" ? "pass" : "revision_required";
}

function reviewFields(question: MeaningMatchQuestion): string[] {
  return [
    `automaticAudit: ${auditEditorialQuestions([question]).errors.length === 0 ? "pass" : "fail"}`,
    `englishUsageReview: ${reviewStatus(question, "english_usage_editor")}`,
    `turkishTranslationReview: ${reviewStatus(question, "turkish_translation_editor")}`,
    `cefrReview: ${reviewStatus(question, "cefr_curriculum_expert")}`,
  ];
}

function finalReviewFields(question: MeaningMatchQuestion): string[] {
  const finalReview = question.editorialReview;
  return [
    `finalDecision: ${finalReview?.decision || "blocked"}`,
    `reviewId: ${finalReview?.reviewId || ""}`,
    `reviewerId: ${finalReview?.reviewerId || ""}`,
    `reviewedAt: ${finalReview?.reviewedAt || ""}`,
    `rubricVersion: ${finalReview?.rubricVersion || ""}`,
  ];
}

export function formatItemDeliveryForm(question: MeaningMatchQuestion): string {
  return [...itemFields(question), ...reviewFields(question), ...finalReviewFields(question)].join("\n");
}
