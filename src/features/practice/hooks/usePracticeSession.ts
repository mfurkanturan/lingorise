import { useCallback, useEffect, useRef, useState } from "react";
import { MeaningMatchQuestion } from "../../../domain/models/content";
import { AnswerQualityMeta } from "../../../domain/review/qualitySignal";

export type { AnswerQualityMeta };

export function usePracticeSession(
  question: MeaningMatchQuestion,
  correctAnswer: string,
  onCheckAnswer: (xpReward: number, quality: AnswerQualityMeta) => void
) {
  const shuffledOptions = question.options ?? [correctAnswer, ...question.wrongOptions];
  const [showHint, setShowHint] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [remindSuccess, setRemindSuccess] = useState(false);

  const baseReward = question.xp || 10;
  const xpReward = showHint ? Math.max(2, baseReward - 2) : baseReward;

  // roadmap Birim 3 §3.1 — an indirect quality signal (response time, hint
  // use, retry count) collected without asking the learner anything new.
  const questionShownAtRef = useRef(Date.now());
  const attemptNumberRef = useRef(1);
  const usedHintRef = useRef(false);
  const checkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // The builder owns option order so keyboard, visible choices and restore agree.
  useEffect(() => {
    setShowHint(false);
    setIsChecking(false);
    setRemindSuccess(false);
    questionShownAtRef.current = Date.now();
    attemptNumberRef.current = 1;
    usedHintRef.current = false;
    // A check still pending when the question changes or the practice closes must not land afterwards.
    return () => {
      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
      checkTimerRef.current = null;
    };
  }, [question.id]);

  const toggleHint = useCallback(() => {
    usedHintRef.current = true;
    setShowHint((prev) => !prev);
  }, []);

  const handleCheck = useCallback(
    (picked: string | null, submitted: boolean) => {
      if (!picked || submitted || isChecking) return;
      setIsChecking(true);
      const isCorrect = picked === correctAnswer;
      const quality: AnswerQualityMeta = {
        responseTimeMs: Date.now() - questionShownAtRef.current,
        attemptNumber: attemptNumberRef.current,
        usedHint: usedHintRef.current || Boolean(question.supported),
      };
      // A wrong attempt (via "Tekrar Dene") means the NEXT check on this same
      // question is no longer a clean first try — count it, then reset the
      // clock so response time reflects thinking time on the retry itself.
      if (!isCorrect) {
        attemptNumberRef.current += 1;
      }
      questionShownAtRef.current = Date.now();
      checkTimerRef.current = setTimeout(() => {
        checkTimerRef.current = null;
        setIsChecking(false);
        onCheckAnswer(xpReward, quality);
      }, 240);
    },
    [isChecking, onCheckAnswer, xpReward, correctAnswer, question.supported]
  );

  return {
    shuffledOptions,
    showHint,
    toggleHint,
    isChecking,
    remindSuccess,
    setRemindSuccess,
    xpReward,
    handleCheck,
  };
}
