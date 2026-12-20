import { DAILY_QUEST_PRACTICE_ID } from "../gamification/badges";
import { ActiveSessionState, LearningItemProgress, UserData } from "../models/user";
import { CURRENT_SCHEMA_VERSION, DEFAULT_USER_DATA } from "./userDefaults";
import { migrateV1ToV2, migrateV2ToV3 } from "./migrations";
import { RawUserData } from "./migrationTypes";
export { CURRENT_SCHEMA_VERSION, DEFAULT_USER_DATA } from "./userDefaults";
export { isLegacyQuestSet, migrateV1ToV2, migrateV2ToV3 } from "./migrations";
export type { RawUserData } from "./migrationTypes";

const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

type SessionAnswer = ActiveSessionState["answers"][number];

function normalizeSessionAnswers(answers: unknown): SessionAnswer[] {
  if (!Array.isArray(answers)) return [];
  return (answers as Partial<SessionAnswer>[])
    .filter((answer) => answer && typeof answer.questionId === "string")
    .map((answer) => ({
      questionId: answer.questionId as string,
      isCorrect: Boolean(answer.isCorrect),
      xpEarned: isFiniteNumber(answer.xpEarned) ? Math.max(0, answer.xpEarned) : 0,
    }));
}

function normalizeWritingOffer(
  offer: ActiveSessionState["writingOffer"],
  questionIds: string[],
): ActiveSessionState["writingOffer"] {
  const isKnown = offer && questionIds.includes(offer.questionId) && ["offered", "open", "done"].includes(offer.status);
  return isKnown ? offer : undefined;
}

function normalizeReversedOptions(
  value: ActiveSessionState["reversedOptions"],
  questionIds: string[],
): ActiveSessionState["reversedOptions"] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const isValidOptions = (options: unknown) => {
    if (!Array.isArray(options) || !options.every(option => typeof option === "string")) return false;
    if (options.length === 5) {
      const form = options[4].replace(/^EN:/, "");
      return ["MEANING_MATCH", "PICK_THE_WORD", "FILL_BLANK", "SUPPORTED", "MANUAL_REVERSE"].includes(form);
    }
    return options.length >= 2 && options.length <= 4;
  };
  return Object.fromEntries(Object.entries(value)
    .filter(([id, options]) => questionIds.includes(id) && isValidOptions(options)));
}

function normalizeSessionIds(raw: Partial<ActiveSessionState>): string[] {
  if (!Array.isArray(raw.questionIds)) return [];
  return raw.questionIds.filter((id): id is string => typeof id === "string" && id.length > 0);
}

function normalizeActiveSession(value: unknown, now: () => number): ActiveSessionState | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<ActiveSessionState>;
  const questionIds = normalizeSessionIds(raw);
  if (questionIds.length === 0) return null;
  const currentIndex = isFiniteNumber(raw.currentIndex)
    ? Math.max(0, Math.min(Math.floor(raw.currentIndex), questionIds.length - 1))
    : 0;
  return {
    sessionId: typeof raw.sessionId === "string" ? raw.sessionId : undefined,
    catalogVersion: typeof raw.catalogVersion === "string" ? raw.catalogVersion : undefined,
    questionIds,
    currentIndex,
    answers: normalizeSessionAnswers(raw.answers),
    sessionMode: raw.sessionMode === "EXAM" || raw.sessionMode === "CHECKPOINT" ? raw.sessionMode : "PRACTICE",
    startedAt: isFiniteNumber(raw.startedAt) ? raw.startedAt : now(),
    pickedAnswer: typeof raw.pickedAnswer === "string" ? raw.pickedAnswer : null,
    submitted: Boolean(raw.submitted),
    writingOffer: normalizeWritingOffer(raw.writingOffer, questionIds),
    reversedOptions: normalizeReversedOptions(raw.reversedOptions, questionIds),
  };
}

/**
 * Migration versioning (roadmap Birim 8.1 / 20). Each version corresponds to
 * one real schema change this app has gone through:
 *   v1 — pre-mastery-tracking data: only solvedQuestionIds and/or the old
 *        mistake queue (`reviewQueue`) existed, no learningProgress at all.
 *   v2 — learningProgress introduced (Sprint 1-2), but quest records could
 *        still carry the old target:2 shape from before the daily-rollover
 *        rewrite.
 *   v3 — schemaVersion is stamped explicitly, quests always carry the
 *        post-rollover shape.
 *   v4 — topic checkpoint results are persisted in topicAssessments.
 * migrateV1ToV2 and migrateV2ToV3 below are the two isolated, single-
 * responsibility steps the roadmap originally asked for (Birim 8's DoD:
 * "her göç izole bir fonksiyon haline getirir"). A future v4 needs only a
 * new migrateV3ToV4 appended to the pipeline in normalizeUserData —
 * neither existing step has to be touched.
 */
/** Infers the version of data written before schemaVersion existed. */
export function detectStoredSchemaVersion(data: RawUserData): number {
  if (typeof data.schemaVersion === "number") return data.schemaVersion;
  if (data.learningProgress && typeof data.learningProgress === "object" && !Array.isArray(data.learningProgress)) {
    return 2;
  }
  if (Array.isArray(data.solvedQuestionIds) || Array.isArray(data.reviewQueue)) return 1;
  return CURRENT_SCHEMA_VERSION; // no recognizable legacy shape — nothing to migrate
}

/** Detects only the old, untouched demo profile; real activity is never reset. */
export function isSeededDemoProfile(data: Partial<UserData>): boolean {
  return (
    data.xp === 120 &&
    data.streak === 3 &&
    data.lastCompletedWord?.word === "quiet" &&
    data.lastCompletedWord?.meaning === "sessiz" &&
    data.solvedQuestionIds?.length === 0 &&
    data.rewardedQuestionIds?.length === 0 &&
    data.practiceHistory?.length === 0
  );
}

/**
 * Strips a stale seeded-demo profile back to real defaults, keeping only the
 * choices an actual user could have made (locale, level, settings). Not a
 * version migration — this predates schemaVersion entirely and can hit data
 * at any version.
 */
function stripSeededDemoProfile(data: RawUserData): RawUserData {
  if (!isSeededDemoProfile(data)) return data;
  return {
    onboardingCompleted: data.onboardingCompleted,
    level: data.level,
    locale: data.locale,
    meaningLanguage: data.meaningLanguage,
    dailyGoalMinutes: data.dailyGoalMinutes,
    practiceSessionSize: data.practiceSessionSize,
    reminderHour: data.reminderHour ?? 19,
    notificationsEnabled: data.notificationsEnabled,
    soundEnabled: data.soundEnabled,
    reduceMotion: data.reduceMotion,
    avatarId: data.avatarId,
    displayName: data.displayName === "LingoRise Bahçıvanı" || data.displayName === "Lingterra Bahçıvanı" ? "" : data.displayName,
  };
}

/** Keeps only non-negative numbers (counts, timestamps); anything else is treated as absent. */
function normalizeNumberMap(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return Object.fromEntries(Object.entries(value).filter(([, count]) => isFiniteNumber(count) && count >= 0));
}

type PracticeSessionSize = UserData["practiceSessionSize"];

const listOr = <T>(value: T[] | undefined): T[] => Array.isArray(value) ? value : [];

function normalizeDailyQuests(parsed: RawUserData, practiceSessionSize: PracticeSessionSize): UserData["dailyQuests"] {
  const rawQuests = (parsed.dailyQuests as UserData["dailyQuests"]) || DEFAULT_USER_DATA.dailyQuests;
  return rawQuests.map((quest) => {
    if (quest.id !== DAILY_QUEST_PRACTICE_ID) return quest;
    if (quest.target <= practiceSessionSize) return quest;
    const current = Math.min(quest.current, practiceSessionSize);
    return {
      ...quest,
      target: practiceSessionSize,
      current,
      completed: current >= practiceSessionSize,
    };
  });
}

function normalizeReminderHour(reminderHour: RawUserData["reminderHour"]): RawUserData["reminderHour"] {
  const hour = Number(reminderHour);
  return Number.isInteger(reminderHour) && hour >= 0 && hour < 24 ? reminderHour : 19;
}

type SettingField =
  | "dailyGoalMinutes" | "practiceSessionSize" | "reminderHour" | "notificationsEnabled" | "soundEnabled"
  | "meaningLanguage" | "locale" | "reduceMotion" | "avatarId" | "displayName";

function normalizeSettings(
  parsed: RawUserData,
  practiceSessionSize: PracticeSessionSize,
): Pick<UserData, SettingField> {
  return {
    locale: parsed.locale === "en" ? "en" : "tr",
    meaningLanguage: parsed.meaningLanguage === "en" ? "en" : "tr",
    dailyGoalMinutes: parsed.dailyGoalMinutes || DEFAULT_USER_DATA.dailyGoalMinutes,
    practiceSessionSize,
    reminderHour: normalizeReminderHour(parsed.reminderHour) as UserData["reminderHour"],
    notificationsEnabled: parsed.notificationsEnabled ?? DEFAULT_USER_DATA.notificationsEnabled,
    soundEnabled: parsed.soundEnabled ?? DEFAULT_USER_DATA.soundEnabled,
    reduceMotion: parsed.reduceMotion ?? DEFAULT_USER_DATA.reduceMotion,
    avatarId: parsed.avatarId || DEFAULT_USER_DATA.avatarId,
    displayName: parsed.displayName || DEFAULT_USER_DATA.displayName,
  };
}

function isRecord(value: unknown): boolean {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * The per-word repair/synthesis logic migrateV1ToV2 depends on. A solved id
 * only ever meant "answered right once", so it is adopted as `learning` —
 * claiming anything stronger would recreate the inflated percentages this
 * record exists to replace.
 */
function fillDefaults(parsed: RawUserData, now: () => number): UserData {
  const practiceSessionSize = [5, 10, 20, 30].includes(parsed.practiceSessionSize as number)
    ? (parsed.practiceSessionSize as PracticeSessionSize)
    : DEFAULT_USER_DATA.practiceSessionSize;
  return {
    ...DEFAULT_USER_DATA,
    ...parsed,
    ...normalizeSettings(parsed, practiceSessionSize),
    favoriteWordIds: listOr(parsed.favoriteWordIds),
    solvedQuestionIds: listOr(parsed.solvedQuestionIds),
    rewardedQuestionIds: listOr(parsed.rewardedQuestionIds),
    unlockedBadges: listOr(parsed.unlockedBadges),
    dailyQuests: normalizeDailyQuests(parsed, practiceSessionSize),
    dailyReviewXpIds: listOr(parsed.dailyReviewXpIds),
    learningProgress: (parsed.learningProgress as Record<string, LearningItemProgress>) || {},
    topicAssessments: isRecord(parsed.topicAssessments) ? parsed.topicAssessments as UserData["topicAssessments"] : {},
    productionAttempts: listOr(parsed.productionAttempts),
    celebratedLevels: listOr(parsed.celebratedLevels),
    passedLevelExams: listOr(parsed.passedLevelExams),
    everydayProgress: normalizeNumberMap(parsed.everydayProgress) ?? {},
    lastSkillPracticeDate: typeof parsed.lastSkillPracticeDate === "string" ? parsed.lastSkillPracticeDate : "",
    practiceHistory: listOr(parsed.practiceHistory),
    questHistory: listOr(parsed.questHistory),
    activeSession: normalizeActiveSession(parsed.activeSession, now),
    xpBySource: normalizeNumberMap(parsed.xpBySource),
    favoritesChangedAt: normalizeNumberMap(parsed.favoritesChangedAt),
    settingsChangedAt: normalizeNumberMap(parsed.settingsChangedAt),
    counterSource: typeof parsed.counterSource === "string" ? parsed.counterSource : undefined,
  };
}

/** Migrates persisted data through every version step and fills in safe defaults. */
export function normalizeUserData(data: Partial<UserData>, now: () => number = Date.now): UserData {
  const stripped = stripSeededDemoProfile(data as RawUserData);
  const v2 = migrateV1ToV2(stripped, now);
  const v3 = migrateV2ToV3(v2);
  return { ...fillDefaults(v3, now), schemaVersion: CURRENT_SCHEMA_VERSION };
}

