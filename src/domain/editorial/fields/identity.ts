import {
  LevelCode,
  MeaningMatchQuestion
} from "../../models/content";
import { AuditPriority, CatalogueAuditContext, MandatoryAuditField } from "../types";


import { FindingReporter } from "../types";

type IdentityField = "id" | "topic" | "topicId" | "unitId" | "lessonId" | "word" | "meaning";

function isBlankString(value: unknown): boolean {
  return !value || typeof value !== "string" || value.trim().length === 0;
}

function requireText(
  question: MeaningMatchQuestion,
  field: IdentityField & MandatoryAuditField,
  finding: { priority: AuditPriority; message: string },
  flagFinding: FindingReporter,
) {
  if (isBlankString(question[field])) {
    flagFinding(finding.priority, field, finding.message);
  }
}

export function validateIdentity(
  question: MeaningMatchQuestion,
  flagFinding: FindingReporter,
  _context?: CatalogueAuditContext,
  _informational: string[] = [],
) {
  // 1. id
  requireText(question, "id", { priority: "P0", message: "id is missing or empty" }, flagFinding);

  // 2. level
  const validLevels: LevelCode[] = ["A1", "A2", "B1", "B2", "C1", "C2"];
  if (!question.level || !validLevels.includes(question.level)) {
    flagFinding("P0", "level", "level missing or invalid LevelCode");
  }

  // 3-8. topic, topicId, unitId, lessonId, word, meaning
  requireText(question, "topic", { priority: "P0", message: "topic missing or empty" }, flagFinding);
  requireText(question, "topicId", {
    priority: "P1", message: "topicId missing for stable curriculum tracking",
  }, flagFinding);
  requireText(question, "unitId", { priority: "P1", message: "unitId missing for lesson unit mapping" }, flagFinding);
  requireText(question, "lessonId", {
    priority: "P1", message: "lessonId missing for lesson unit mapping",
  }, flagFinding);
  requireText(question, "word", { priority: "P0", message: "word target missing or empty" }, flagFinding);
  requireText(question, "meaning", { priority: "P0", message: "meaning translation missing or empty" }, flagFinding);
}
