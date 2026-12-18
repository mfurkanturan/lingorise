import { ReactNode, useEffect, useState } from "react";
import { useApplication } from "../context/ApplicationContext";
import { AppDialog } from "../components/AppDialog";
import { evaluateWriting, isWritingTaskReady, WritingCheck } from "../domain/learning/writing";
import { MeaningMatchQuestion } from "../domain/models/content";
import { ActiveSessionState } from "../domain/models/user";
import { ProductionForm } from "../features/practice/components/ProductionForm";
import { usePracticeExit } from "../features/practice/hooks/usePracticeExit";
import { Copy, Locale } from "../i18n/en";
import { SessionMode } from "../state/useAppSession";

type WritingOffer = ActiveSessionState["writingOffer"];

interface WritingOfferInput {
  copy: Copy;
  locale: Locale;
  question: MeaningMatchQuestion;
  englishWord: string;
  /** The answer was submitted, correct and in a practice session. */
  eligible: boolean;
  writingOffer?: WritingOffer;
  onWritingOfferChange: (offer: WritingOffer) => void;
}

function useWritingAttempt(question: MeaningMatchQuestion) {
  const application = useApplication();
  const [response, setResponse] = useState("");
  const [result, setResult] = useState<WritingCheck | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const task = application.writing.getTask(question.id);

  useEffect(() => {
    setResponse("");
    setResult(null);
    setSaveError(false);
  }, [question.id]);

  const submit = async () => {
    if (!task || !response.trim() || saving) return;
    setResult(evaluateWriting(task, response));
    setSaving(true);
    const saved = await application.data.saveWritingAttempt({
      questionId: question.id, response: response.trim(), createdAt: Date.now(),
    });
    setSaveError(!saved);
    setSaving(false);
  };
  const change = (value: string) => { setResponse(value); setResult(null); setSaveError(false); };
  return { task, response, result, saving, saveError, submit, change };
}

/** The optional writing task offered after a correct practice answer, and the form that runs it. */
export function useWritingOffer(input: WritingOfferInput): { activeOffer: WritingOffer; content: ReactNode } {
  const { copy, locale, question, writingOffer, onWritingOfferChange } = input;
  const attempt = useWritingAttempt(question);
  const { task } = attempt;
  const offerIsOpen = writingOffer?.questionId === question.id && writingOffer.status !== "done";
  const activeOffer = input.eligible && offerIsOpen
    && isWritingTaskReady(task, question.id, question.level, input.englishWord) ? writingOffer : undefined;
  if (!activeOffer || !task) return { activeOffer, content: null };
  const content = (
    <ProductionForm copy={copy} locale={locale} task={task} status={activeOffer.status as "offered" | "open"}
      response={attempt.response} result={attempt.result} saving={attempt.saving} saveError={attempt.saveError}
      onStart={() => onWritingOfferChange({ ...activeOffer, status: "open" })}
      onSkip={() => onWritingOfferChange({ ...activeOffer, status: "done" })}
      onChange={attempt.change}
      onSubmit={() => { void attempt.submit(); }} />
  );
  return { activeOffer, content };
}

export function PracticeExitDialog({ copy, exit, sessionMode, reduceMotion }: {
  copy: Copy; exit: ReturnType<typeof usePracticeExit>; sessionMode: SessionMode; reduceMotion: boolean;
}) {
  const isExam = sessionMode === "EXAM";
  return (
    <AppDialog
      visible={exit.dialogVisible}
      title={exit.title}
      message={exit.message}
      appearance="session"
      icon={{ name: isExam ? "school-outline" : "leaf-outline" }}
      primaryAction={{
        label: isExam ? copy.game.examExitCancel : copy.game.exitCancel,
        onPress: exit.cancelExit,
      }}
      secondaryAction={{
        label: isExam ? copy.game.examExitConfirm : copy.game.exitConfirm,
        onPress: exit.confirmExit,
        destructive: true,
      }}
      onRequestClose={exit.cancelExit}
      reduceMotion={reduceMotion}
    />
  );
}
