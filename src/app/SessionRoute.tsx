import { displayLocale } from "../domain/models/locale";
import { ReactElement } from "react";
import { useApplication } from "../context/ApplicationContext";
import { MeaningMatchQuestion } from "../domain/models/content";
import { wordPair } from "../domain/practice/questionForms";
import { shouldOfferWriting } from "../domain/learning/writing";
import { Copy } from "../i18n/en";
import { OnboardingScreen } from "../screens/OnboardingScreen";
import { PracticeScreen } from "../screens/PracticeScreen";
import { useAppSession } from "../state/useAppSession";
import { useUserProgress } from "../state/useUserProgress";
import { BadgeUnlockCelebration } from "../features/practice/components/BadgeUnlockCelebration";

interface Props {
  session: ReturnType<typeof useAppSession>;
  userProgress: ReturnType<typeof useUserProgress>;
  copy: Copy;
  onAccountPress?: () => void;
}

export function SessionRoute({ session, userProgress, copy, onAccountPress }: Props): ReactElement | null {
  const application = useApplication();
  const { userData, recordAnswer, bookmarkQuestion } = userProgress;
  if (session.screen === "onboarding") {
    return (
      <OnboardingScreen
        copy={copy}
        level={userData.level}
        step={session.onboardingStep}
        choices={{ locale: displayLocale(userData), meaningLanguage: userData.meaningLanguage,
          onLocale: userProgress.setLocale, onMeaning: userProgress.setMeaningLanguage }}
        dailyGoalMinutes={userData.dailyGoalMinutes}
        notificationsEnabled={userData.notificationsEnabled}
        onStep={session.setOnboardingStep}
        onGoalSelect={userProgress.setDailyGoalMinutes}
        onNotificationToggle={userProgress.setNotificationsEnabled}
        onLevel={level => { if (level) userProgress.setLevel(level); }}
        onComplete={() => { userProgress.completeOnboarding(); session.goToHome(); }}
        onOpenAuth={onAccountPress}
        onBack={session.goToHome}
      />
    );
  }

  if (session.screen !== "practice" || !session.currentQuestion) return null;

  const question: MeaningMatchQuestion = session.currentQuestion;
  const correctAnswer = question.meaning || question.answer || "";
  return (
    <>
      <PracticeScreen
        copy={copy}
        question={question}
        index={session.currentIndex}
        totalQuestions={session.sessionQuestions.length || 1}
        sessionMode={session.sessionMode}
        locale={displayLocale(userData)}
        writingOffer={session.writingOffer}
        onWritingOfferChange={session.setWritingOffer}
        picked={session.picked}
        submitted={session.submitted}
        isSessionCompleted={session.isSessionCompleted}
        sessionAnswers={session.sessionAnswers}
        onPick={session.setPicked}
        onCheck={(xpReward, quality) => {
          const pickedAnswer = session.picked || "";
          const isCorrect = pickedAnswer === correctAnswer;
          const { sessionMode } = session;
          const actualXpEarned = application.calculateAnswerXp(userData, question, pickedAnswer, xpReward, sessionMode);
          session.recordSessionStep(isCorrect, actualXpEarned);
          recordAnswer({ question, picked: pickedAnswer, xpReward, sessionMode, quality });
          const englishWord = wordPair(question).word;
          const writingTask = application.writing.getTask(question.id);
          const writingQuestion = { id: question.id, level: question.level, word: englishWord };
          const writingAnswer = { mode: sessionMode, isCorrect, alreadyOffered: Boolean(session.writingOffer) };
          if (shouldOfferWriting(writingTask, writingQuestion, writingAnswer)) {
            session.setWritingOffer({ questionId: question.id, status: "offered" });
          }
          session.setSubmitted(true);
        }}
        onRetry={session.retryQuestion}
        onNext={session.nextQuestion}
        onRemindLater={item => bookmarkQuestion(item.id)}
        onBack={session.goToHome}
        soundEnabled={userData.soundEnabled}
        reduceMotion={userData.reduceMotion}
      />
      <BadgeUnlockCelebration
        badgeId={userProgress.badgeUnlockQueue[0]}
        locale={displayLocale(userData)}
        reduceMotion={userData.reduceMotion}
        onDismiss={userProgress.dismissBadgeUnlock}
      />
    </>
  );
}
