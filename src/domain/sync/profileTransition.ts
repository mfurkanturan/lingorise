import { UserData } from "../models/user";
import { mergeUserData } from "./progressMerge";
import { AccountClosedError, RemoteUserDataResult, RemoteStateUnknownError } from "./remoteSync";

export type GuestProgressChoice = "merge" | "account";

export function compareProfileProgress(guest: UserData, account: UserData, now: Date) {
  const guestWords = new Set(guest.solvedQuestionIds);
  const accountWords = new Set(account.solvedQuestionIds);
  return { guestWords: guestWords.size, accountWords: accountWords.size,
    additionalWords: [...guestWords].filter(id => !accountWords.has(id)).length,
    guestXp: guest.xp, accountXp: account.xp, mergedXp: mergeUserData(guest, account, now).xp };
}

/** Whether a profile holds any learning progress worth keeping. */
export function hasLearningProgress(data: UserData): boolean {
  return Boolean(Object.keys(data.everydayProgress ?? {}).length || data.xp > 0 || data.solvedQuestionIds.length ||
    data.rewardedQuestionIds.length || data.favoriteWordIds.length || data.unlockedBadges.length ||
    data.passedLevelExams.length || Object.keys(data.learningProgress).length ||
    Object.keys(data.topicAssessments).length || data.practiceHistory.length || data.productionAttempts.length ||
    data.lastSkillPracticeDate);
}

/** How the account session is being opened. */
export interface GuestMergeSession {
  restoringSession: boolean;
  accountCached: boolean;
}

const GUEST_MERGE_FIELDS: Array<keyof UserData> = [
  "everydayProgress", "lastSkillPracticeDate", "xp", "streak", "solvedQuestionIds", "rewardedQuestionIds", "favoriteWordIds",
  "unlockedBadges", "learningProgress", "topicAssessments", "passedLevelExams", "practiceHistory",
  "questHistory", "productionAttempts", "dailyQuests",
];

const byJson = (a: unknown, b: unknown) => JSON.stringify(a).localeCompare(JSON.stringify(b));

/** Order-independent form of a value, so equal progress compares equal. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical).sort(byJson);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, entry]) => [key, canonical(entry)]));
  }
  return value;
}

/** Only skip the prompt on restoring an already established account session. */
export function shouldOfferGuestMerge(
  guest: UserData,
  { restoringSession, accountCached }: GuestMergeSession,
  account: UserData | undefined,
  now: Date,
): boolean {
  if (!hasLearningProgress(guest) || (restoringSession && accountCached)) return false;
  if (!account) return true;
  const merged = mergeUserData(guest, account, now);
  const baseline = mergeUserData(account, account, now);
  return GUEST_MERGE_FIELDS.some(field =>
    JSON.stringify(canonical(merged[field])) !== JSON.stringify(canonical(baseline[field])));
}

/** Where the account's own progress can come from. */
export interface AccountProgressSource {
  cache: UserData | null;
  remote: RemoteUserDataResult;
  /** Used when neither the cache nor the cloud holds the account. */
  empty: UserData;
}

/** Select account data only after the learner has explicitly chosen what to do with guest data. */
export function selectAccountProgress(
  guest: UserData,
  { cache: accountCache, remote, empty }: AccountProgressSource,
  choice: GuestProgressChoice,
  now: Date,
): UserData {
  if (remote.status === "failed") throw new RemoteStateUnknownError(remote.error);
  if (remote.status === "deleted") throw new AccountClosedError();
  const account = remote.status === "found"
    ? accountCache ? mergeUserData(accountCache, remote.data, now) : remote.data
    : accountCache ?? { ...empty, locale: guest.locale, meaningLanguage: guest.meaningLanguage };
  // A practice in progress belongs to its profile, never the guest being imported.
  const deviceLocal = {
    activeSession: accountCache?.activeSession ?? null,
    lastCompletedWord: accountCache?.lastCompletedWord,
    counterSource: accountCache?.counterSource,
  };
  return choice === "merge"
    ? { ...mergeUserData(guest, account, now), ...deviceLocal }
    : { ...account, ...deviceLocal };
}
