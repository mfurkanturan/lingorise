import { HomeScreen } from "../../screens/HomeScreen";
import { MainRouteDependencies } from "../mainRoute.types";

export function HomeRoute({
  userData, copy, homeViewModel, allQuestions, getPendingTopicCheckpoint, startPracticeSafe,
  session, handleTabPress, userProgress, setLevelSwitcherOpen, markGardenExplainerSeen,
}: MainRouteDependencies) {
  const pendingCheckpoint = getPendingTopicCheckpoint({
    level: userData.level,
    solvedIds: userData.solvedQuestionIds,
    learningProgress: userData.learningProgress,
    locale: userData.locale,
    topicAssessments: userData.topicAssessments,
  });

  return (
    <HomeScreen
      key={userData.meaningLanguage}
      copy={copy}
      locale={userData.locale}
      viewModel={homeViewModel}
      onSkillPracticed={userProgress.markSkillPracticed}
      unitPath={userData.level === "A1" && !userData.activeSession && !pendingCheckpoint && !homeViewModel.isLevelFullyLearned ? { locale: userData.locale, history: userData.everydayProgress ?? {}, complete: userProgress.completeEverydayStep } : undefined}
      activeTab="garden"
      onLevelPress={() => setLevelSwitcherOpen(true)}
      onQuestPress={pendingCheckpoint && !homeViewModel.isLevelFullyLearned
        ? session.goToPracticeHome : () => startPracticeSafe()}
      onPracticePress={session.goToPracticeHome}
      onWordPress={wordData => {
        const match = allQuestions.find(question =>
          (question.word && question.word.toLowerCase() === wordData.word.toLowerCase())
          || (question.prompt && question.prompt.toLowerCase() === wordData.word.toLowerCase()),
        );
        startPracticeSafe(match ? [match] : undefined);
      }}
      onTabPress={handleTabPress}
      onRefresh={userProgress.refresh}
      reduceMotion={userData.reduceMotion}
      showGardenExplainer={!userData.hasSeenGardenExplainer}
      onDismissGardenExplainer={markGardenExplainerSeen}
    />
  );
}
