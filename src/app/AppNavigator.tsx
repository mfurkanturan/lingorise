import { displayLocale } from "../domain/models/locale";
import { useEffect, useMemo, useState } from "react";
import { GlobalAppLayout } from "../components/GlobalAppLayout";
import { GlobalTopBarProps } from "../components/GlobalTopBar";
import { useApplication } from "../context/ApplicationContext";
import { Copy, studyCopy } from "../i18n/en";
import { HomeTab } from "../features/home/home.types";
import { useHomeViewModel } from "../features/home/hooks/useHomeViewModel";
import { useAppSession } from "../state/useAppSession";
import { useUserProgress } from "../state/useUserProgress";
import { UserData } from "../domain/models/user";
import { LevelPromotionModal } from "../features/home/components/LevelPromotionModal";
import { LevelSwitcherModal } from "../features/home/components/LevelSwitcherModal";
import { getMainRoute } from "./getMainRoute";
import { SessionRoute } from "./SessionRoute";
import { DeepLinkTarget, useDeepLinkNavigation, useFailureNoticeToasts, useSafeSessionStarts } from "./navigatorHooks";

// Records a level-completion exam's result exactly once per attempt. The
// exam is the sole way a level is marked complete now (roadmap
// 18-srs-flow-hardening.md "sınav" redesign) — no per-word mastery
// percentage feeds this any more.
function useSessionResultRecording(session: ReturnType<typeof useAppSession>, level: UserData["level"]) {
  const application = useApplication();
  const [recordSessionResult] = useState(application.createResultRecorder);
  const { sessionMode, isSessionCompleted, sessionQuestions, sessionAnswers } = session;
  useEffect(() => {
    recordSessionResult({
      mode: sessionMode, completed: isSessionCompleted,
      level, questions: sessionQuestions, answers: sessionAnswers
    });
  }, [recordSessionResult, sessionMode, isSessionCompleted, sessionQuestions, sessionAnswers, level]);
}

interface Props {
  userProgress: ReturnType<typeof useUserProgress>;
  onAccountPress?: () => void;
  deepLinkTarget?: DeepLinkTarget | null;
  onDeepLinkConsumed?: () => void;
}

export function AppNavigator({ userProgress, onAccountPress, deepLinkTarget, onDeepLinkConsumed }: Props) {
  const application = useApplication();
  const { allQuestions } = application.catalogue;
  const { getQuestionsByLevel } = application.catalogue;
  const { isLevelReady } = application.catalogue;
  const { isExamAvailable } = application.learning;
  const { getTopicProgressSummaries, getNextCurriculumLesson, getPendingTopicCheckpoint } = application.learning;

  const { userData: profile, setLocale, setLevel, markGardenExplainerSeen } = userProgress;
  const userData = useMemo(() => ({ ...profile, locale: displayLocale(profile) }), [profile]);
  const session = useAppSession(userData, userProgress.setActiveSession);
  const [levelSwitcherOpen, setLevelSwitcherOpen] = useState(false);

  const copy = studyCopy(userData.locale, userData.meaningLanguage);
  useFailureNoticeToasts(userProgress, copy);
  const homeViewModel = useHomeViewModel(userData, copy, userData.locale);

  const { startPracticeSafe, startExamSafe } = useSafeSessionStarts(session, copy, userData.level);
  useSessionResultRecording(session, userData.level);
  useDeepLinkNavigation(session, deepLinkTarget, onDeepLinkConsumed);

  if (session.screen === "onboarding" || (session.screen === "practice" && session.currentQuestion)) {
    return <SessionRoute session={session} userProgress={userProgress} copy={copy} onAccountPress={onAccountPress} />;
  }

  const topBarProps: GlobalTopBarProps = {
    level: userData.level,
    streak: userData.streak,
    locale: userData.locale,
    levelLabel: copy.home.levelPrefix,
    streakLabel: copy.home.streakAccessibility,
    onLevelPress: () => setLevelSwitcherOpen(true),
    onRefresh: userProgress.refresh,
  };

  const handleTabPress = (tab: HomeTab) => {
    if (tab === "garden") session.goToHome();
    else if (tab === "practice") session.goToPracticeHome();
    else if (tab === "progress") session.goToProgress();
    else if (tab === "profile") session.goToProfile();
  };

  const { activeTab, content } = getMainRoute({
    userData, copy, homeViewModel, getQuestionsByLevel, isLevelReady, isExamAvailable,
    getTopicProgressSummaries, getNextCurriculumLesson, getPendingTopicCheckpoint,
    startPracticeSafe, startExamSafe, setPracticeSessionSize: userProgress.setPracticeSessionSize,
    setLocale, setLevel, session, userProgress, onAccountPress, markGardenExplainerSeen, handleTabPress,
    allQuestions, setLevelSwitcherOpen,
  });
  return (
    <>
      <GlobalAppLayout
        topBarProps={topBarProps}
        copy={copy}
        activeTab={activeTab}
        onTabPress={handleTabPress}
      >
        {content}
      </GlobalAppLayout>

      <LevelModals
        userProgress={userProgress}
        copy={copy}
        levelSwitcherOpen={levelSwitcherOpen}
        onCloseLevelSwitcher={() => setLevelSwitcherOpen(false)}
      />
    </>
  );
}

interface LevelModalsProps {
  userProgress: ReturnType<typeof useUserProgress>;
  copy: Copy;
  levelSwitcherOpen: boolean;
  onCloseLevelSwitcher: () => void;
}

function LevelModals({ userProgress, copy, levelSwitcherOpen, onCloseLevelSwitcher }: LevelModalsProps) {
  const { evaluatePromotion } = useApplication().learning;
  const { userData, setLevel, markLevelCelebrated } = userProgress;
  const promotion = evaluatePromotion(
    userData.level,
    userData.passedLevelExams || [],
    userData.celebratedLevels || []
  );
  return (
    <>
      <LevelSwitcherModal
        copy={copy}
        visible={levelSwitcherOpen}
        currentLevel={userData.level}
        solvedQuestionIds={userData.solvedQuestionIds}
        passedLevelExams={userData.passedLevelExams || []}
        onSelect={setLevel}
        onClose={onCloseLevelSwitcher}
        reduceMotion={userData.reduceMotion}
      />

      <LevelPromotionModal
        copy={copy}
        level={userData.level}
        promotion={promotion}
        visible={promotion.shouldCelebrate}
        onAdvance={(next) => {
          markLevelCelebrated(userData.level);
          setLevel(next);
        }}
        onDismiss={() => markLevelCelebrated(userData.level)}
        reduceMotion={userData.reduceMotion}
      />
    </>
  );
}
