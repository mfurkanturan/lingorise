import { useApplication } from "../../../context/ApplicationContext";
import { useMemo } from "react";
import { UserData } from "../../../domain/models/user";
import { Copy, Locale } from "../../../i18n/en";
import { HomeViewModel } from "../home.types";
import { buildCollection, buildSkillProgress } from "../homeViewModelParts";
import { buildWeekStrip } from "../weekStripModel";
import { buildGreeting } from "../greetingModel";
import { buildDailyPractice, buildLevelLearning, greetingEyebrowFor } from "../homeDailyModel";

const COLLECTION_SIZE = 8;

export function useHomeViewModel(userData: UserData, copy: Copy, locale: Locale): HomeViewModel {
  const application = useApplication();
  const { todayISO, nowDate } = application.clock;
  const { getQuestionsByLevel } = application.catalogue;
  const { getLevelUnitInfo } = application.catalogue;
  const { getRecommendedWord } = application.content;

  return useMemo(() => {
    const levelQuestions = getQuestionsByLevel(userData.level);
    const rewardedIds = userData.rewardedQuestionIds || [];
    const learning = buildLevelLearning(levelQuestions, rewardedIds);
    const { learnedWordsGlobal, gardenProgress, solvedInLevel, vocabPercent, isLevelFullyLearned } = learning;
    const stageName = locale === "tr" ? gardenProgress.stageNameTr : gardenProgress.stageNameEn;
    const skillProgress = buildSkillProgress(copy.home, userData.level, solvedInLevel, vocabPercent);
    const recommended = getRecommendedWord(userData.level, userData.solvedQuestionIds);

    const today = todayISO();
    const daily = buildDailyPractice(userData, today);
    const { practiceState, practiceTargetCount, practiceCompletedCount } = daily;

    const weekStrip = buildWeekStrip(
      today,
      (userData.practiceHistory || []).filter((entry) => entry.answers > 0).map((entry) => entry.date),
      copy.home.weekdayShort.split("|"),
    );

    const collection = buildCollection(levelQuestions, rewardedIds, COLLECTION_SIZE);

    // Units turn an amorphous 320-word level into finishable chunks.
    const unitInfo = getLevelUnitInfo(userData.level, userData.solvedQuestionIds);
    const greetingEyebrow = greetingEyebrowFor(copy.home, nowDate().getHours());

    const greeting = buildGreeting(copy.home, {
      level: userData.level,
      isNewLearner: solvedInLevel === 0 && userData.xp === 0,
      practiceState,
      practiceTargetCount,
      practiceCompletedCount,
      isLevelFullyLearned,
      vocabPercent,
    });

    return {
      level: userData.level,
      xp: userData.xp,
      streak: userData.streak,
      stageName,
      gardenProgress,
      dailyQuests: daily.dailyQuests,
      isDailyCompleted: daily.isDailyCompleted,
      practiceState,
      practiceCompletedCount,
      practiceTargetCount,
      dailyXpEarned: daily.dailyXpEarned,
      dailyXpTarget: daily.dailyXpTarget,
      unitNumber: unitInfo.unitIndex + 1,
      unitCount: unitInfo.unitCount,
      unitLearned: unitInfo.learnedInUnit,
      unitTotal: unitInfo.questions.length,
      isLevelFullyLearned,
      masteredWords: learnedWordsGlobal,
      questHistory: userData.questHistory || [],
      greetingEyebrow,
      greetingTitle: greeting.title,
      greetingSubtitle: greeting.subtitle,
      skillProgress,
      recommendedWord: recommended,
      weekStrip,
      collection,
      badges: userData.unlockedBadges || [],
    };
  }, [userData, copy, locale, getQuestionsByLevel, getLevelUnitInfo, getRecommendedWord, todayISO, nowDate]);
}
