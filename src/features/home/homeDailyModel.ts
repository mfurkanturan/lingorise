import { calculateGardenProgress } from "../../domain/gamification/xp";
import { MeaningMatchQuestion } from "../../domain/models/content";
import { UserData } from "../../domain/models/user";
import { Copy } from "../../i18n/en";
import { PracticeState } from "./home.types";

const XP_PER_WORD = 10;

export function buildLevelLearning(levelQuestions: MeaningMatchQuestion[], rewardedIds: string[]) {
  const levelQuestionIds = new Set(levelQuestions.map((question) => question.id));
  // A word counts once it's genuinely learned (answered correctly) — full
  // stop. There is no separate "mastered vs. still learning" sub-status any
  // more (roadmap 18-srs-flow-hardening.md "sınav" redesign, 2026-08-26):
  // level completion is decided by the exam, not by resurfaced words.
  const learnedWordsGlobal = rewardedIds.length;
  const gardenProgress = calculateGardenProgress(learnedWordsGlobal);
  const solvedInLevel = rewardedIds.filter((id) => levelQuestionIds.has(id)).length;
  const total = levelQuestions.length;
  const vocabPercent = total > 0 ? Math.round((solvedInLevel / total) * 100) : 0;
  // Once every word in the level has been rewarded, buildDailySession has
  // nothing left to draw from (CORE-004) — this is the one signal screens
  // need to stop offering a daily-practice CTA and point at the level
  // exam / next level instead.
  const isLevelFullyLearned = total > 0 && solvedInLevel >= total;
  return { learnedWordsGlobal, gardenProgress, solvedInLevel, vocabPercent, isLevelFullyLearned };
}

export function buildDailyPractice(userData: UserData, today: string) {
  const dailyQuests = userData.dailyQuests || [];
  const isDailyCompleted = dailyQuests.length > 0 && dailyQuests.every((q) => q.completed);
  const practiceQuest = dailyQuests.find((q) => q.id === "quest_daily_practice");
  const sessionSize = userData.practiceSessionSize || 20;

  // Both numbers come straight from the quest the user is actually working
  // against, so what the card shows is what they really answered.
  const practiceTargetCount = practiceQuest?.target || sessionSize;
  const practiceCompletedCount = practiceQuest?.current || 0;

  let practiceState: PracticeState = "not_started";
  if (practiceQuest?.completed) practiceState = "completed";
  else if (practiceCompletedCount > 0) practiceState = "in_progress";

  // What the day is really worth: every word plus the quest bonuses on offer.
  const questBonusTotal = dailyQuests.reduce((sum, quest) => sum + quest.xpReward, 0);
  const dailyXpTarget = practiceTargetCount * XP_PER_WORD + questBonusTotal;
  const dailyXpEarned =
    (userData.practiceHistory || []).find((entry) => entry.date === today)?.xp || 0;
  return {
    dailyQuests, isDailyCompleted, practiceState, practiceTargetCount, practiceCompletedCount,
    dailyXpTarget, dailyXpEarned,
  };
}

export function greetingEyebrowFor(home: Copy["home"], hour: number): string {
  if (hour >= 5 && hour < 12) return home.morning;
  if (hour >= 12 && hour < 18) return home.afternoon;
  return home.evening;
}
