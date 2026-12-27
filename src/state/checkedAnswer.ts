import { buildActiveSession } from "../application/sessionRestoration";
import { shouldOfferWriting, WritingTask } from "../domain/learning/writing";
import { MeaningMatchQuestion } from "../domain/models/content";
import { ActiveSessionState, UserData } from "../domain/models/user";
import { wordPair } from "../domain/practice/questionForms";
import { AnswerQualityMeta } from "../domain/review/qualitySignal";

type SessionMode = ActiveSessionState["sessionMode"];
type WritingOffer = ActiveSessionState["writingOffer"];
/** The running practice as the session hook mirrors it into the stored active session. */
export type RunningSession = Parameters<typeof buildActiveSession>[0] & { active: boolean };

/**
 * The running session as it stands once its current question is answered, built
 * exactly as the session hook mirrors it, so the mirror finds nothing new to save.
 * Null when no practice is running or it has no current question.
 */
export function answeredSnapshot(session: RunningSession, record: { isCorrect: boolean; xpEarned: number },
  writingOffer: WritingOffer): ActiveSessionState | null {
  const { active, ...running } = session;
  const question = running.questions[running.currentIndex];
  if (!active || !question) return null;
  const answers = [...running.answers, { questionId: question.id, ...record }];
  return buildActiveSession({ ...running, answers, submitted: true, writingOffer });
}

/** The running session's part in checking an answer. */
export interface CheckedAnswerSession {
  picked: string | null;
  sessionMode: SessionMode;
  writingOffer: WritingOffer;
  answeredSession(record: { isCorrect: boolean; xpEarned: number }, offer: WritingOffer): ActiveSessionState | null;
  recordSessionStep(isCorrect: boolean, xpEarned: number): void;
  setWritingOffer(offer: WritingOffer): void;
  setSubmitted(submitted: boolean): void;
}

export interface CheckedAnswerApp {
  calculateAnswerXp(data: UserData, question: MeaningMatchQuestion, picked: string, xpReward: number,
    mode: SessionMode): number;
  getWritingTask(questionId: string): WritingTask | undefined;
  recordAnswer(answer: {
    question: MeaningMatchQuestion; picked: string; xpReward: number; sessionMode: SessionMode;
    quality: AnswerQualityMeta; session: ActiveSessionState;
  }): boolean;
}

export interface CheckedAnswer {
  question: MeaningMatchQuestion;
  correctAnswer: string;
  xpReward: number;
  quality: AnswerQualityMeta;
  userData: UserData;
}

/**
 * Records a checked answer together with the answered session, and shows it in
 * the running session only once it was accepted: a replayed or late check
 * (a double tap, a check landing after the learner moved on) changes nothing.
 */
export function applyCheckedAnswer(app: CheckedAnswerApp, session: CheckedAnswerSession, check: CheckedAnswer) {
  const { question, xpReward, quality } = check;
  const picked = session.picked || "";
  const isCorrect = picked === check.correctAnswer;
  const { sessionMode } = session;
  const xpEarned = app.calculateAnswerXp(check.userData, question, picked, xpReward, sessionMode);
  const writingQuestion = { id: question.id, level: question.level, word: wordPair(question).word };
  const offered = shouldOfferWriting(app.getWritingTask(question.id), writingQuestion,
    { mode: sessionMode, isCorrect, alreadyOffered: Boolean(session.writingOffer) });
  const writingOffer: WritingOffer = offered ? { questionId: question.id, status: "offered" } : session.writingOffer;
  const answered = session.answeredSession({ isCorrect, xpEarned }, writingOffer);
  if (!answered) return false;
  if (!app.recordAnswer({ question, picked, xpReward, sessionMode, quality, session: answered })) return false;
  session.recordSessionStep(isCorrect, xpEarned);
  if (offered) session.setWritingOffer(writingOffer);
  session.setSubmitted(true);
  return true;
}
