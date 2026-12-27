import { localDayKey, shiftDay } from "../calendar";
import { mergeLearningProgress } from "../learning/mastery";
import { UserData } from "../models/user";
import {
  laterDateString, mergeDailyQuestsSameDay, mergeDailyScopedValue, mergePracticeHistory,
  mergeProductionAttempts, mergeQuestHistory, mergeTopicAssessments, normalizedStreak,
  pickLevelByRecency, unionValues,
} from "./progressMergeFields";
import { mergeFavorites, mergeSettings } from "./lastWriteWins";
import { mergeCounts, mergeXp } from "./sourceCounters";
export { mergeTopicAssessments } from "./progressMergeFields";

/**
 * Every merge strategy this app's persisted progress fields actually need.
 * Not every field is progress that must never regress — some are per-device
 * settings, some are derived/transient UI state — so this is not a single
 * blanket rule, per field, matching its real product meaning.
 */
export type FieldStrategy =
  | "MONOTONIC_MAX_NUMBER"
  | "LATER_DATE_STRING"
  | "MOST_RECENTLY_SET_LEVEL"
  | "UNION_STRING_ARRAY"
  | "DAILY_SCOPED_UNION_STRING_ARRAY"
  | "RICHER_LEARNING_PROGRESS"
  | "MERGE_TOPIC_ASSESSMENTS"
  | "MERGE_DAILY_QUESTS"
  | "MERGE_QUEST_HISTORY"
  | "MERGE_PRACTICE_HISTORY"
  | "MERGE_PRODUCTION_ATTEMPTS"
  | "SOURCE_COUNTER"
  | "LAST_WRITE_WINS"
  | "LAST_WRITE_WINS_PER_ITEM"
  | "OR_TRUE_BOOLEAN"
  | "LATEST_TIMESTAMP_NUMBER"
  | "DEVICE_LOCAL"
  | "REMOTE_AUTHORITATIVE";

/**
 * The canonical, single declaration of what every persisted UserData field
 * means for cross-device merge. `Record<keyof UserData, FieldStrategy>` means
 * this object fails to type-check the moment a new field is added to
 * `UserData` without a corresponding entry here — that compiler failure is
 * what prevents a repeat of the historical defect (DATA-QA-002 /
 * RELEASE-QA-001): a progress field silently absent from every merge path.
 *
 * A field's category is chosen from its real product meaning, not a default:
 * - MONOTONIC_MAX_NUMBER / LATER_DATE_STRING: an achievement that must never
 *   regress once reached on either device. `streak` additionally normalizes
 *   each side against the real clock before comparing (`normalizedStreak`,
 *   below) — a raw `Math.max` alone let a long-unopened, frozen-stale
 *   streak survive against a correctly-decayed side (DATA-QA-006).
 * - MOST_RECENTLY_SET_LEVEL: `level` is NOT an achievement — per
 *   `LevelSwitcherModal`'s own doc comment, "every level is selectable,
 *   access is never locked," including switching to an EARLIER level to
 *   review it. Treating it as monotonic-max (DATA-QA-005) let a stale,
 *   higher remote value silently override a deliberate recent downgrade.
 *   The correct semantic is latest-write-wins, keyed by `levelSetAt`
 *   (stamped whenever `setLevel()` runs, whether from a manual switch,
 *   onboarding, or automatic promotion) — falling back to the old
 *   higher-value heuristic only when neither side has a timestamp yet
 *   (pre-migration data).
 * - UNION_STRING_ARRAY: a set of facts (ids, unlocked levels) where "once
 *   true on either device" should stay true everywhere.
 * - DAILY_SCOPED_UNION_STRING_ARRAY: a set of facts that resets every
 *   calendar day (see `dailyReviewXpIds`'s own field comment in types/user.ts)
 *   — unioned for the same open day (including the travel overlap); across a
 *   day boundary, the more current side wins outright instead, or yesterday's
 *   ids would wrongly suppress today's rewards.
 * - RICHER_LEARNING_PROGRESS / MERGE_DAILY_QUESTS / MERGE_QUEST_HISTORY /
 *   MERGE_PRACTICE_HISTORY: structured records where a naive last-write-wins
 *   or blanket union would either lose real progress or double-count it —
 *   each gets its own per-key richer-record merge. MERGE_DAILY_QUESTS is
 *   additionally day-scoped for the same reason as DAILY_SCOPED_UNION_STRING_ARRAY
 *   — `DailyQuest` carries no date of its own, so merging across a day
 *   boundary by quest id would let yesterday's `completed: true` silently
 *   mark today's freshly-rolled-over quest complete, blocking that day's XP.
 * - OR_TRUE_BOOLEAN: a one-way flag (has this ever happened) that should
 *   stay true once true anywhere.
 * - LATEST_TIMESTAMP_NUMBER: an informational "most recent event" marker.
 * - DEVICE_LOCAL: transient, on-device-only UI state that must never be
 *   resurrected from, or overwritten onto, another device.
 * - REMOTE_AUTHORITATIVE: an account-level setting where the most recently
 *   cloud-synced value is treated as canonical — this matches the app's
 *   existing, unflagged behavior for these fields; nothing here changes it.
 */
export const PROGRESS_FIELD_STRATEGY: Record<keyof UserData, FieldStrategy> = {
  onboardingCompleted: "OR_TRUE_BOOLEAN",
  xp: "SOURCE_COUNTER",
  xpBySource: "SOURCE_COUNTER",
  counterSource: "DEVICE_LOCAL",
  level: "MOST_RECENTLY_SET_LEVEL",
  levelSetAt: "LATEST_TIMESTAMP_NUMBER",
  locale: "LAST_WRITE_WINS",
  meaningLanguage: "LAST_WRITE_WINS",
  streak: "MONOTONIC_MAX_NUMBER",
  lastActiveDate: "LATER_DATE_STRING",
  dailyGoalMinutes: "LAST_WRITE_WINS",
  practiceSessionSize: "LAST_WRITE_WINS",
  reminderHour: "LAST_WRITE_WINS",
  notificationsEnabled: "LAST_WRITE_WINS",
  soundEnabled: "LAST_WRITE_WINS",
  reduceMotion: "LAST_WRITE_WINS",
  avatarId: "LAST_WRITE_WINS",
  displayName: "LAST_WRITE_WINS",
  settingsChangedAt: "LAST_WRITE_WINS",
  favoriteWordIds: "LAST_WRITE_WINS_PER_ITEM",
  favoritesChangedAt: "LAST_WRITE_WINS_PER_ITEM",
  solvedQuestionIds: "UNION_STRING_ARRAY",
  rewardedQuestionIds: "UNION_STRING_ARRAY",
  unlockedBadges: "UNION_STRING_ARRAY",
  dailyQuests: "MERGE_DAILY_QUESTS",
  dailyReviewXpIds: "DAILY_SCOPED_UNION_STRING_ARRAY",
  learningProgress: "RICHER_LEARNING_PROGRESS",
  topicAssessments: "MERGE_TOPIC_ASSESSMENTS",
  celebratedLevels: "UNION_STRING_ARRAY",
  passedLevelExams: "UNION_STRING_ARRAY",
  everydayProgress: "LATEST_TIMESTAMP_NUMBER",
  lastSkillPracticeDate: "LATER_DATE_STRING",
  practiceHistory: "MERGE_PRACTICE_HISTORY",
  productionAttempts: "MERGE_PRODUCTION_ATTEMPTS",
  questHistory: "MERGE_QUEST_HISTORY",
  activeSession: "DEVICE_LOCAL",
  lastSyncSuccessAt: "LATEST_TIMESTAMP_NUMBER",
  lastKnownServerDate: "REMOTE_AUTHORITATIVE",
  schemaVersion: "REMOTE_AUTHORITATIVE",
  hasSeenGardenExplainer: "OR_TRUE_BOOLEAN",
  lastCompletedWord: "DEVICE_LOCAL",
};

const DEVICE_LOCAL_FIELDS = new Set(Object.keys(PROGRESS_FIELD_STRATEGY)
  .filter(key => PROGRESS_FIELD_STRATEGY[key as keyof UserData] === "DEVICE_LOCAL"));

/** True when an update changes a field the account's cloud copy holds; unknown fields count. */
export function changesSyncedFields(previous: UserData, next: UserData): boolean {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  return [...keys].some(key => !DEVICE_LOCAL_FIELDS.has(key) &&
    previous[key as keyof UserData] !== next[key as keyof UserData]);
}

/**
 * The single production merge function for signed-in cold-start/login
 * synchronization. Both `mergeAndSyncUserData` (production) and the merge
 * regression suite (tests) call this exact function — there is no second,
 * hand-copied implementation anywhere (see VERIFY-QA-001 / GLOBAL-QA-002).
 *
 * Applies every field's strategy from `PROGRESS_FIELD_STRATEGY` above.
 */
export function mergeUserData(local: UserData, remote: UserData, today: Date): UserData {
  return {
    ...remote, // REMOTE_AUTHORITATIVE baseline for account-setting fields
    ...mergeXp(local, remote),
    ...mergeSettings(local, remote),
    ...mergeProgression(local, remote, today),
    ...mergeLearningRecords(local, remote, localDayKey(today)),
    ...mergeActivity(local, remote),
  };
}

type FieldsOf<K extends keyof UserData> = Pick<UserData, K>;

function mergeProgression(
  local: UserData,
  remote: UserData,
  today: Date,
): FieldsOf<"streak" | "lastActiveDate" | "level" | "levelSetAt"> {
  return {
    streak: Math.max(
      normalizedStreak(local.streak || 0, local.lastActiveDate, today),
      normalizedStreak(remote.streak || 0, remote.lastActiveDate, today)
    ),
    lastActiveDate: laterDateString(local.lastActiveDate, remote.lastActiveDate),
    level: pickLevelByRecency(local.level, remote.level, local.levelSetAt, remote.levelSetAt),
    levelSetAt: Math.max(local.levelSetAt || 0, remote.levelSetAt || 0) || undefined,
  };
}

type LearningRecordField =
  | "solvedQuestionIds" | "rewardedQuestionIds" | "unlockedBadges" | "favoriteWordIds" | "favoritesChangedAt"
  | "dailyReviewXpIds" | "celebratedLevels" | "passedLevelExams" | "learningProgress" | "topicAssessments"
  | "dailyQuests" | "questHistory";

function mergeLearningRecords(local: UserData, remote: UserData, today: string): FieldsOf<LearningRecordField> {
  // Compare daily state together during travel without moving either profile's history.
  const tomorrow = shiftDay(today, 1);
  const scope = (date: string) => date === tomorrow ? today : date;
  const localDay = <T>(value: T) => ({ date: scope(local.lastActiveDate), value });
  const remoteDay = <T>(value: T) => ({ date: scope(remote.lastActiveDate), value });
  return {
    solvedQuestionIds: unionValues(local.solvedQuestionIds, remote.solvedQuestionIds),
    rewardedQuestionIds: unionValues(local.rewardedQuestionIds, remote.rewardedQuestionIds),
    unlockedBadges: unionValues(local.unlockedBadges, remote.unlockedBadges),
    ...mergeFavorites(local, remote),
    dailyReviewXpIds: mergeDailyScopedValue(
      localDay(local.dailyReviewXpIds),
      remoteDay(remote.dailyReviewXpIds),
      unionValues
    ),
    celebratedLevels: unionValues(local.celebratedLevels, remote.celebratedLevels),
    passedLevelExams: unionValues(local.passedLevelExams, remote.passedLevelExams),
    learningProgress: mergeLearningProgress(local.learningProgress || {}, remote.learningProgress || {}),
    topicAssessments: mergeTopicAssessments(local.topicAssessments || {}, remote.topicAssessments || {}),
    dailyQuests: mergeDailyScopedValue(
      localDay(local.dailyQuests),
      remoteDay(remote.dailyQuests),
      mergeDailyQuestsSameDay
    ),
    questHistory: mergeQuestHistory(local.questHistory, remote.questHistory),
  };
}

type ActivityField =
  | "everydayProgress" | "lastSkillPracticeDate" | "practiceHistory" | "productionAttempts" | "onboardingCompleted"
  | "hasSeenGardenExplainer" | "lastSyncSuccessAt" | "activeSession" | "lastCompletedWord" | "counterSource";

function mergeActivity(local: UserData, remote: UserData): FieldsOf<ActivityField> {
  return {
    everydayProgress: mergeCounts(local.everydayProgress ?? {}, remote.everydayProgress ?? {}),
    lastSkillPracticeDate: laterDateString(local.lastSkillPracticeDate ?? "", remote.lastSkillPracticeDate ?? ""),
    practiceHistory: mergePracticeHistory(local.practiceHistory, remote.practiceHistory),
    productionAttempts: mergeProductionAttempts(local.productionAttempts, remote.productionAttempts),
    onboardingCompleted: Boolean(local.onboardingCompleted) || Boolean(remote.onboardingCompleted),
    hasSeenGardenExplainer: Boolean(local.hasSeenGardenExplainer) || Boolean(remote.hasSeenGardenExplainer),
    lastSyncSuccessAt: Math.max(local.lastSyncSuccessAt || 0, remote.lastSyncSuccessAt || 0) || undefined,
    activeSession: local.activeSession ?? null,
    lastCompletedWord: local.lastCompletedWord,
    counterSource: local.counterSource,
  };
}

/**
 * What an upload stores: this device's copy with the cloud's progress from
 * other devices merged in. Settings and favourites follow their timestamps.
 */
export function mergeForUpload(local: UserData, server: UserData, today: Date): UserData {
  return mergeUserData(local, server, today);
}
