import { PracticeHubScreen } from "../../screens/PracticeHubScreen";
import { MainRouteDependencies } from "../mainRoute.types";

export function PracticeHubRoute({
  userData, copy, getQuestionsByLevel, getPendingTopicCheckpoint, getNextCurriculumLesson,
  getTopicProgressSummaries, isExamAvailable, startPracticeSafe, startExamSafe, homeViewModel,
  handleTabPress, session, userProgress,
}: MainRouteDependencies) {
  const levelQuestions = getQuestionsByLevel(userData.level);
  const knownQuestionIds = Array.from(
    new Set([...(userData.solvedQuestionIds || []), ...(userData.rewardedQuestionIds || [])]),
  );
  const topicQuery = {
    level: userData.level,
    solvedIds: knownQuestionIds,
    learningProgress: userData.learningProgress,
    locale: userData.locale,
    topicAssessments: userData.topicAssessments,
  };
  const pendingCheckpoint = getPendingTopicCheckpoint(topicQuery);
  const nextLesson = getNextCurriculumLesson(topicQuery);
  const nextTopic = nextLesson
    ? getTopicProgressSummaries(topicQuery).find(topic => topic.topicId === nextLesson.topicId)
    : undefined;
  const unrewardedLevelQuestions = levelQuestions.filter(
    question => !userData.rewardedQuestionIds.includes(question.id),
  );
  const sessionQuestionCount = Math.min(userData.practiceSessionSize, unrewardedLevelQuestions.length);

  return (
    <PracticeHubScreen
      key={userData.meaningLanguage}
      copy={copy}
      locale={userData.locale}
      level={userData.level}
      xp={userData.xp}
      streak={userData.streak}
      unitPath={["A1", "A2"].includes(userData.level) ? { locale: userData.locale, history: userData.everydayProgress ?? {}, complete: userProgress.completeEverydayStep } : undefined}
      practiceSessionSize={userData.practiceSessionSize}
      onPracticeSessionSizeChange={userProgress.setPracticeSessionSize}
      onStartDailyPractice={reverseMode => startPracticeSafe(undefined, reverseMode)}
      curriculumNext={nextLesson && nextTopic ? {
        topicTitle: nextTopic.title,
        objective: nextTopic.objective,
        lessonTitle: userData.locale === "tr" ? nextLesson.titleTr : nextLesson.titleEn,
        remainingCount: sessionQuestionCount,
      } : null}
      onStartCurriculumPractice={reverseMode => startPracticeSafe(undefined, reverseMode)}
      pendingCheckpoint={pendingCheckpoint
        ? { topicId: pendingCheckpoint.topicId, topicTitle: pendingCheckpoint.title, questionCount: 10 }
        : null}
      onStartCheckpoint={topicId => session.startTopicCheckpoint(userData.level, topicId)}
      isExamAvailable={isExamAvailable(userData.level)}
      isExamPassed={(userData.passedLevelExams || []).includes(userData.level)}
      onStartExam={startExamSafe}
      hasDueReviews={homeViewModel.hasDueReviews}
      isLevelFullyLearned={homeViewModel.isLevelFullyLearned}
      onTabPress={handleTabPress}
    />
  );
}
