import { createDailyQuests, DAILY_QUEST_PRACTICE_ID } from "../gamification/badges";
import { deriveStatus } from "../learning/mastery";
import { LearningItemProgress } from "../models/user";
import { DEFAULT_EASE_FACTOR } from "../review/spacedRepetition";
import { DEFAULT_USER_DATA } from "./userDefaults";
import { LegacyReviewItem, RawUserData } from "./migrationTypes";

const DAY_MS = 24 * 60 * 60 * 1000;
const MIGRATION_SPREAD_DAYS = 7;

/** Fills missing counters on a stored record and re-derives its status. */
function repairStoredItem(item: LearningItemProgress): LearningItemProgress {
  const repaired: LearningItemProgress = {
    status: item.status || "learning",
    attempts: item.attempts ?? 0,
    correctCount: item.correctCount ?? 0,
    wrongCount: item.wrongCount ?? 0,
    consecutiveWrongCount: item.consecutiveWrongCount,
    repetitions: item.repetitions ?? 0,
    distinctCorrectDays: item.distinctCorrectDays ?? 0,
    lastCorrectDate: item.lastCorrectDate,
    intervalDays: item.intervalDays ?? 0,
    easeFactor: item.easeFactor || DEFAULT_EASE_FACTOR,
    nextReviewAt: item.nextReviewAt ?? 0,
    lastAnsweredAt: item.lastAnsweredAt,
    serverSyncedAt: item.serverSyncedAt,
  };
  return { ...repaired, status: deriveStatus(repaired) };
}

function repairStoredProgress(stored: object): Record<string, LearningItemProgress> {
  const migrated: Record<string, LearningItemProgress> = {};
  for (const [id, item] of Object.entries(stored as Record<string, LearningItemProgress>)) {
    migrated[id] = repairStoredItem(item);
  }
  return migrated;
}

// A solved id only ever meant "answered right once", so it is adopted as
// `learning` — claiming anything stronger would recreate the inflated
// percentages this record exists to replace.
//
// Their schedules are spread across the coming days rather than all coming
// due at once: a learner with hundreds of solved words should not open the
// app to a wall of reviews that also blocks every new word.
function adoptSolvedIds(solvedQuestionIds: string[], now: number): Record<string, LearningItemProgress> {
  const migrated: Record<string, LearningItemProgress> = {};
  solvedQuestionIds.forEach((id, index) => {
    const dayOffset = index % MIGRATION_SPREAD_DAYS;
    migrated[id] = {
      status: "learning",
      attempts: 1,
      correctCount: 1,
      wrongCount: 0,
      repetitions: 1,
      distinctCorrectDays: 1,
      intervalDays: 1,
      easeFactor: DEFAULT_EASE_FACTOR,
      nextReviewAt: now + dayOffset * DAY_MS,
      lastAnsweredAt: now,
    };
  });
  return migrated;
}

type LegacyCounterField =
  | "status" | "attempts" | "correctCount" | "wrongCount" | "repetitions" | "distinctCorrectDays" | "lastCorrectDate";

/** Recall counters: the current record wins, the legacy queue only fills gaps. */
function legacyCounters(
  existing: LearningItemProgress | undefined,
  legacy: LegacyReviewItem,
): Pick<LearningItemProgress, LegacyCounterField> {
  const current: Partial<LearningItemProgress> = existing ?? {};
  return {
    status: current.status || "learning",
    attempts: current.attempts ?? Math.max(1, legacy.mistakeCount || 1),
    correctCount: current.correctCount ?? 0,
    wrongCount: current.wrongCount ?? (legacy.mistakeCount || 1),
    repetitions: current.repetitions ?? (legacy.repetitions || 0),
    distinctCorrectDays: current.distinctCorrectDays ?? 0,
    lastCorrectDate: current.lastCorrectDate,
  };
}

type LegacyScheduleField = "intervalDays" | "easeFactor" | "nextReviewAt" | "lastAnsweredAt";

/** Review schedule: the legacy queue's pending review wins over the current record. */
function legacySchedule(
  existing: LearningItemProgress | undefined,
  legacy: LegacyReviewItem,
  currentTime: () => number,
): Pick<LearningItemProgress, LegacyScheduleField> {
  const current: Partial<LearningItemProgress> = existing ?? {};
  return {
    intervalDays: legacy.intervalDays ?? current.intervalDays ?? 0,
    easeFactor: legacy.easeFactor || current.easeFactor || DEFAULT_EASE_FACTOR,
    nextReviewAt: legacy.nextReviewAt ?? current.nextReviewAt ?? currentTime(),
    lastAnsweredAt: current.lastAnsweredAt ?? legacy.lastMistakeAt,
  };
}

function fromLegacyReview(
  existing: LearningItemProgress | undefined,
  legacy: LegacyReviewItem,
  currentTime: () => number,
): LearningItemProgress {
  const item: LearningItemProgress = {
    ...legacyCounters(existing, legacy),
    ...legacySchedule(existing, legacy, currentTime),
  };
  return { ...item, status: deriveStatus(item) };
}

function migrateLearningProgress(
  stored: unknown,
  solvedQuestionIds: string[],
  legacyReviewQueue: LegacyReviewItem[],
  currentTime: () => number
): Record<string, LearningItemProgress> {
  const migrated = stored && typeof stored === "object" && !Array.isArray(stored)
    ? repairStoredProgress(stored)
    : adoptSolvedIds(solvedQuestionIds, currentTime());

  // Words that only lived in the old mistake queue keep their schedule so no
  // pending review is silently dropped by the rewrite.
  for (const legacy of legacyReviewQueue) {
    if (!legacy?.questionId) continue;
    migrated[legacy.questionId] = fromLegacyReview(migrated[legacy.questionId], legacy, currentTime);
  }

  return migrated;
}

/**
 * v1 → v2: the pre-mastery-tracking shape — only solvedQuestionIds and/or
 * the old mistake queue — gets a real per-word learningProgress record for
 * the first time.
 *
 * This step intentionally still detects its own input by SHAPE (does a
 * structured learningProgress object already exist?) inside
 * migrateLearningProgress, rather than trusting the caller's version number
 * to decide whether to run at all. That is not an oversight: it makes the
 * step idempotent and self-healing, so it stays safe to run unconditionally
 * on every load — not gated to "only when version < 2" — repairing a record
 * with a missing serverSyncedAt or a stale derived `status` even on data
 * that is already nominally current. A version-number gate alone would lose
 * that safety net the first time schemaVersion itself is missing, wrong, or
 * from a future app version being opened on an older build.
 */
export function migrateV1ToV2(data: RawUserData, now: () => number = Date.now): RawUserData {
  const legacyReviewQueue: LegacyReviewItem[] = Array.isArray(data.reviewQueue) ? data.reviewQueue : [];
  return {
    ...data,
    learningProgress: migrateLearningProgress(
      data.learningProgress,
      Array.isArray(data.solvedQuestionIds) ? data.solvedQuestionIds : [],
      legacyReviewQueue,
      now
    ),
  };
}

/**
 * Quests saved before the daily-rollover rewrite counted "answers submitted"
 * with a target of 2. Current practice quests can also be short when
 * the catalogue has only one or two playable words left.
 */
export function isLegacyQuestSet(quests: unknown, schemaVersion?: number): boolean {
  if (!Array.isArray(quests) || quests.length === 0) return true;
  const practice = quests.find((quest) => quest?.id === DAILY_QUEST_PRACTICE_ID);
  if (!practice || !Number.isInteger(practice.target) || practice.target < 1) return true;
  if (practice.target > 2) return false;
  return (schemaVersion !== undefined && schemaVersion < 3) || practice.titleKey !== "questDailyPractice";
}

/**
 * v2 → v3: reissues quest records still carrying the pre-daily-rollover
 * shape, so nobody is left staring at a permanently completed two-step day.
 * Same self-detecting design as migrateV1ToV2, for the same reason.
 */
export function migrateV2ToV3(data: RawUserData): RawUserData {
  if (!isLegacyQuestSet(data.dailyQuests, data.schemaVersion)) return data;
  const sessionSize = [5, 10, 20, 30].includes(data.practiceSessionSize as number)
    ? (data.practiceSessionSize as number)
    : DEFAULT_USER_DATA.practiceSessionSize;
  const hadLegacyReviewQueue = Array.isArray(data.reviewQueue) && data.reviewQueue.length > 0;
  return {
    ...data,
    dailyQuests: createDailyQuests(sessionSize, hadLegacyReviewQueue),
  };
}

/**
 * Fills in safe defaults for any field that is missing or malformed. This is
 * NOT a version migration — it is defensive normalization that must run on
 * every load regardless of schema version, since storage can be corrupted,
 * partially written, or simply new (a fresh install with no legacy shape at
 * all). By the time this runs, migrateV1ToV2/migrateV2ToV3 have already
 * guaranteed learningProgress and dailyQuests are well-formed, so this only
 * has to defend the remaining fields.
 */
