import { localDayKey, practiceDay } from "../calendar";
import { evaluateBadges, updateDailyQuests } from "../gamification/badges";
import { AnswerQualityMeta, inferQuality } from "../review/qualitySignal";
import { createLearningOutcomeRecorder } from "../learning/mastery";
import { MeaningMatchQuestion } from "../models/content";
import { LearningItemProgress, PracticeHistoryEntry, UserData } from "../models/user";
import { addToHistoryEntry, addXp, LEGACY_SOURCE } from "../sync/sourceCounters";
import { isItemDue } from "../review/spacedRepetition";


export type PracticeSessionMode = "PRACTICE" | "EXAM" | "CHECKPOINT";

/** Flat payout for clearing a due review, capped to once per word per day. */
const REVIEW_XP_REWARD = 5;

/** One submitted answer, independent of when it was given. */
export interface PracticeAnswer {
  question: MeaningMatchQuestion;
  picked: string;
  xpReward: number;
  sessionMode?: PracticeSessionMode;
  quality?: AnswerQualityMeta;
}

/** When the answer was given; `today` defaults to the local date of `now`. */
export interface PracticeAnswerClock {
  now: number;
  today?: string;
  random?: () => number;
}

type AnswerXpState = Pick<UserData, "learningProgress" | "rewardedQuestionIds" | "dailyReviewXpIds" | "dailyQuests">;

const isAssessmentSession = (sessionMode: PracticeSessionMode) => sessionMode === "EXAM" || sessionMode === "CHECKPOINT";

/** Classify before recording the answer, while its original due time is still available. */
function answerRewards(previous: AnswerXpState, answer: PracticeAnswer, now: number) {
  const { question, picked, sessionMode = "PRACTICE" } = answer;
  const isCorrect = picked === (question.meaning || question.answer);
  const isNew = !previous.rewardedQuestionIds.includes(question.id);
  const due = isItemDue(previous.learningProgress?.[question.id], now);
  const paid = previous.dailyReviewXpIds?.includes(question.id);
  const credit = isCorrect && (isNew || due) && !paid;
  const wordXp = credit ? (isNew ? answer.xpReward : REVIEW_XP_REWARD) : 0;
  const quests = credit && !isAssessmentSession(sessionMode)
    ? updateDailyQuests(previous.dailyQuests, { type: due ? "REVIEW" : "PRACTICE", isCorrect })
    : { updatedQuests: previous.dailyQuests, bonusXpEarned: 0 };
  return { isCorrect, due, isNew, credit, dailyQuests: quests.updatedQuests, xpEarned: wordXp + quests.bonusXpEarned };
}

export function calculatePracticeAnswerXp(previous: AnswerXpState, answer: PracticeAnswer, now: number): number {
  return answerRewards(previous, answer, now).xpEarned;
}

interface HistoryEntryUpdate {
  source: string;
  isCorrect: boolean;
  xpEarned: number;
}

function nextPracticeHistory(previous: UserData, today: string, update: HistoryEntryUpdate): UserData["practiceHistory"] {
  const { source, isCorrect, xpEarned } = update;
  const previousHistory = previous.practiceHistory || [];
  const hasTodayEntry = previousHistory.some((entry) => entry.date === today);
  const addAnswer = (entry: PracticeHistoryEntry) => addToHistoryEntry(entry, source, isCorrect, xpEarned);
  const history = hasTodayEntry
    ? previousHistory.map((entry) => entry.date === today ? addAnswer(entry) : entry)
    : [...previousHistory, addAnswer({ date: today, answers: 0, correct: 0, xp: 0 })];
  return history.slice(-30);
}

export function usedAnswerHint(answer: PracticeAnswer) {
  return Boolean(answer.quality?.usedHint) || answer.xpReward < (answer.question.xp || 10);
}

function fastFirstRecall(answer: PracticeAnswer, firstCorrect: boolean, item?: LearningItemProgress) {
  const { quality } = answer;
  if (!firstCorrect || item?.attempts || quality?.attemptNumber !== 1) return false;
  if (!Number.isFinite(quality.responseTimeMs) || quality.responseTimeMs < 0) return false;
  return inferQuality(quality.responseTimeMs, usedAnswerHint(answer), true, quality.attemptNumber) >= 4;
}

function recordSubmittedAnswer(
  item: LearningItemProgress | undefined,
  { isCorrect, due, fastFirst }: { isCorrect: boolean; due: boolean; fastFirst: boolean },
  clock: PracticeAnswerClock & { today: string },
) {
  // Early successes break a run of mistakes but provide no spaced recall evidence.
  if (isCorrect && item?.attempts && !due) {
    return {
      ...item,
      attempts: item.attempts + 1,
      correctCount: item.correctCount + 1,
      lastAnsweredAt: clock.now,
      consecutiveWrongCount: 0,
    };
  }
  const recordOutcome = createLearningOutcomeRecorder(clock.random, fastFirst);
  return recordOutcome(item, isCorrect, clock.today, clock.now);
}

/** Applies one submitted answer without depending on React or navigation. */
export function applyPracticeAnswer(previous: UserData, answer: PracticeAnswer, clock: PracticeAnswerClock): UserData {
  const { question } = answer;
  const { now } = clock;
  const today = practiceDay(clock.today ?? localDayKey(new Date(now)), previous.lastActiveDate);
  const { isCorrect, due, isNew, credit, dailyQuests, xpEarned } = answerRewards(previous, answer, now);
  const firstCorrect = isCorrect && isNew;
  const source = previous.counterSource ?? LEGACY_SOURCE;

  const item = previous.learningProgress?.[question.id];
  const fastFirst = fastFirstRecall(answer, firstCorrect, item) && !previous.solvedQuestionIds.includes(question.id);
  const nextItem = recordSubmittedAnswer(item, { isCorrect, due, fastFirst }, { ...clock, today });

  const intermediateState: UserData = {
    ...previous,
    ...addXp(previous, source, xpEarned),
    rewardedQuestionIds: firstCorrect ? [...previous.rewardedQuestionIds, question.id] : previous.rewardedQuestionIds,
    solvedQuestionIds: firstCorrect && !previous.solvedQuestionIds.includes(question.id)
      ? [...previous.solvedQuestionIds, question.id] : previous.solvedQuestionIds,
    dailyReviewXpIds: credit ? [...(previous.dailyReviewXpIds || []), question.id] : previous.dailyReviewXpIds,
    learningProgress: { ...previous.learningProgress, [question.id]: nextItem },
    dailyQuests,
    practiceHistory: nextPracticeHistory(previous, today, { source, isCorrect, xpEarned }),
    lastCompletedWord: {
      word: question.word || question.prompt || "",
      meaning: question.meaning || question.answer || "",
      level: question.level,
    },
  };

  return {
    ...intermediateState,
    unlockedBadges: evaluateBadges(intermediateState),
  };
}
