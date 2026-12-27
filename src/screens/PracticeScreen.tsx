import { ScrollView, StatusBar, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Copy, Locale } from "../i18n/en";
import { MeaningMatchQuestion } from "../domain/models/content";
import { canRevealEnglish, wordPair } from "../domain/practice/questionForms";
import { SessionMode } from "../state/useAppSession";
import { useSpeech } from "../features/practice/hooks/useSpeech";
import { usePracticeSession, AnswerQualityMeta } from "../features/practice/hooks/usePracticeSession";
import { usePracticeFeedback } from "../features/practice/hooks/usePracticeFeedback";
import { usePracticeExit } from "../features/practice/hooks/usePracticeExit";
import { usePracticeScroll } from "../features/practice/hooks/usePracticeScroll";

import { ActiveSessionState } from "../domain/models/user";
import { PracticeHeader } from "../features/practice/components/PracticeHeader";
import { S } from "../features/practice/practice.styles";
import { PracticeExitDialog, useWritingOffer } from "./PracticeWritingOffer";
import { CompletedPracticeSummary, PracticeQuestionContent, usePracticeKeyboardShortcuts } from "./PracticeScreenParts";

interface Props {
  copy: Copy;
  question: MeaningMatchQuestion;
  index: number;
  totalQuestions: number;
  sessionMode: SessionMode;
  locale: Locale;
  writingOffer?: ActiveSessionState["writingOffer"];
  onWritingOfferChange: (offer: ActiveSessionState["writingOffer"]) => void;
  picked: string | null;
  submitted: boolean;
  isSessionCompleted?: boolean;
  sessionAnswers?: { questionId: string; isCorrect: boolean; xpEarned: number }[];
  onPick: (answer: string) => void;
  onCheck: (xpReward: number, quality: AnswerQualityMeta) => void;
  onRetry: () => void;
  onNext: () => void;
  onRemindLater?: (q: MeaningMatchQuestion) => void;
  onBack: () => void;
  soundEnabled?: boolean;
  reduceMotion?: boolean;
}

/** The answer to check against and the English word to speak for this question. */
function questionWords(question: MeaningMatchQuestion) {
  const correctAnswer = question.meaning || question.answer || "";
  const englishWord = wordPair(question).word;
  return { correctAnswer, englishWord };
}

export function PracticeScreen(props: Props) {
  const { copy, question, index, totalQuestions, sessionMode, picked, submitted, onPick, onNext, onBack } = props;
  const { isSessionCompleted = false, sessionAnswers = [], soundEnabled = true, reduceMotion = false } = props;

  const { correctAnswer, englishWord } = questionWords(question);
  const isCorrect = submitted && picked === correctAnswer;
  const isLastQuestion = index + 1 >= totalQuestions;

  const canSpeak = soundEnabled && (canRevealEnglish(question, submitted));
  const speech = useSpeech(canSpeak ? englishWord : "", question.pronunciation, canSpeak, reduceMotion);
  const session = usePracticeSession(question, correctAnswer, props.onCheck);
  const feedback = usePracticeFeedback(submitted, isCorrect, reduceMotion);
  const { scrollProps, feedbackLayout } = usePracticeScroll(question.id, submitted, feedback.isMotionReduced);
  const { activeOffer, content: writingContent } = useWritingOffer({
    copy, locale: props.locale, question, englishWord,
    eligible: submitted && isCorrect && sessionMode === "PRACTICE",
    writingOffer: props.writingOffer, onWritingOfferChange: props.onWritingOfferChange,
  });

  const exit = usePracticeExit({ copy, completed: isSessionCompleted, answeredCount: sessionAnswers.length,
    totalQuestions, onBack, isExam: sessionMode === "EXAM" });

  const advance = () => {
    if (activeOffer) props.onWritingOfferChange({ ...activeOffer, status: "done" });
    onNext();
  };
  usePracticeKeyboardShortcuts({
    question, submitted, isChecking: session.isChecking, picked, onPick, onNext: advance, canAdvance: !activeOffer,
    handleCheck: session.handleCheck,
  });

  if (isSessionCompleted) {
    return (
      <CompletedPracticeSummary
        copy={copy} sessionMode={sessionMode} answers={sessionAnswers} totalQuestions={totalQuestions} onBack={onBack}
      />
    );
  }

  const recordedCurrentAnswer = [...sessionAnswers].reverse().find((answer) => answer.questionId === question.id);
  const displayedXpEarned = recordedCurrentAnswer?.xpEarned ?? session.xpReward;

  return (
    <SafeAreaView style={S.safe} edges={["top", "bottom"]}>
      <StatusBar barStyle="dark-content" />
      <View style={S.shell}>
        <PracticeHeader
          copy={copy}
          index={index}
          totalQuestions={totalQuestions}
          isExamMode={sessionMode === "EXAM"}
          onBack={exit.requestExit}
        />

        <ScrollView {...scrollProps} contentContainerStyle={S.content} showsVerticalScrollIndicator={false}>
          <PracticeQuestionContent
            copy={copy} question={question} session={session} speech={speech} feedback={feedback}
            correctAnswer={correctAnswer} picked={picked} submitted={submitted} isCorrect={isCorrect}
            isLastQuestion={isLastQuestion} displayedXpEarned={displayedXpEarned}
            writingContent={writingContent} feedbackLayout={feedbackLayout}
            onPick={onPick} onNext={advance} onRetry={props.onRetry} onRemindLater={props.onRemindLater}
            sessionMode={sessionMode} onCheckAnswer={() => session.handleCheck(picked, submitted)}
          />
        </ScrollView>
      </View>

      <PracticeExitDialog copy={copy} exit={exit} sessionMode={sessionMode} reduceMotion={reduceMotion} />
    </SafeAreaView>
  );
}
