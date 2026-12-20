import { createDailyQuests } from "../gamification/badges";
import { UserData } from "../models/user";

export const CURRENT_SCHEMA_VERSION = 4;

export const DEFAULT_USER_DATA: UserData = {
  onboardingCompleted: false,
  xp: 0,
  level: "A1",
  locale: "tr",
  meaningLanguage: "tr",
  streak: 0,
  lastActiveDate: "",
  dailyGoalMinutes: 5,
  practiceSessionSize: 20,
  reminderHour: 19,
  notificationsEnabled: false,
  soundEnabled: true,
  reduceMotion: false,
  avatarId: "sprig",
  displayName: "",
  favoriteWordIds: [],
  solvedQuestionIds: [],
  rewardedQuestionIds: [],
  unlockedBadges: [],
  dailyQuests: createDailyQuests(20, false),
  dailyReviewXpIds: [],
  learningProgress: {},
  topicAssessments: {},
  productionAttempts: [],
  celebratedLevels: [],
  passedLevelExams: [],
  practiceHistory: [],
  questHistory: [],
  activeSession: null,
};

/** Only absent profiles use the device preference. Stored profiles follow normalization. */
export function newProfile(languageTag: string): UserData {
  const locale = /^tr(?:[-_]|$)/i.test(languageTag) ? "tr" : "en";
  return { ...DEFAULT_USER_DATA, locale, meaningLanguage: locale };
}
