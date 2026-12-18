import { evaluateBadges, updateDailyQuests } from "../gamification/badges";
import { createLearningOutcomeRecorder, recordLearningOutcome } from "../learning/mastery";
import { MeaningMatchQuestion } from "../models/content";
import { PracticeHistoryEntry, UserData } from "../models/user";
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
}

/** When the answer was given; `today` defaults to the UTC date of `now`. */
export interface PracticeAnswerClock {
  now: number;
  today?: string;
  random?: () => number;
}

type AnswerXpState = Pick<UserData, "learningProgress" | "rewardedQuestionIds" | "dailyReviewXpIds" | "dailyQuests">;

const isAssessmentSession = (sessionMode: PracticeSessionMode) => sessionMode === "EXAM" || sessionMode === "CHECKPOINT";

function wordXpFor(previous: AnswerXpState, answer: PracticeAnswer, now: number): number {
  const { question, xpReward } = answer;
  if (!previous.rewardedQuestionIds.includes(question.id)) return xpReward;
  const existingItem = previous.learningProgress?.[question.id];
  const alreadyPaidToday = (previous.dailyReviewXpIds || []).includes(question.id);
  return isItemDue(existingItem, now) && !alreadyPaidToday ? REVIEW_XP_REWARD : 0;
}

/** Calculates the XP delta for one submitted answer using the same rules as the state transition. */
export function calculatePracticeAnswerXp(previous: AnswerXpState, answer: PracticeAnswer, now: number): number {
  const { question, picked, sessionMode = "PRACTICE" } = answer;
  const isCorrect = picked === (question.meaning || question.answer);
  if (!isCorrect) return 0;

  const wordXp = wordXpFor(previous, answer, now);
  if (isAssessmentSession(sessionMode)) return wordXp;

  const isFirstEncounter = !previous.rewardedQuestionIds.includes(question.id);
  const questEvent = isFirstEncounter ? "PRACTICE" : "REVIEW";
  const questResult = updateDailyQuests(previous.dailyQuests, { type: questEvent, isCorrect });
  return wordXp + questResult.bonusXpEarned;
}

interface RewardLists {
  solvedQuestionIds: string[];
  rewardedQuestionIds: string[];
  dailyReviewXpIds: string[];
}

function nextRewardLists(previous: UserData, questionId: string, isCorrect: boolean, wasDue: boolean): RewardLists {
  const nextSolved = [...previous.solvedQuestionIds];
  const nextRewarded = [...previous.rewardedQuestionIds];
  const nextReviewXpIds = [...(previous.dailyReviewXpIds || [])];
  const lists = { solvedQuestionIds: nextSolved, rewardedQuestionIds: nextRewarded, dailyReviewXpIds: nextReviewXpIds };
  if (!isCorrect) return lists;

  if (!nextRewarded.includes(questionId)) {
    nextRewarded.push(questionId);
    if (!nextSolved.includes(questionId)) {
      nextSolved.push(questionId);
    }
  } else if (wasDue && !nextReviewXpIds.includes(questionId)) {
    // One payout per word per day, and only for words that were actually
    // due — otherwise replaying known words would mint XP on demand.
    nextReviewXpIds.push(questionId);
  }
  return lists;
}

function nextDailyQuests(previous: UserData, answer: PracticeAnswer, isCorrect: boolean): UserData["dailyQuests"] {
  const isFirstEncounter = !previous.rewardedQuestionIds.includes(answer.question.id);
  if (isAssessmentSession(answer.sessionMode ?? "PRACTICE")) return previous.dailyQuests;
  const questEvent = isFirstEncounter ? "PRACTICE" : "REVIEW";
  return updateDailyQuests(previous.dailyQuests, { type: questEvent, isCorrect }).updatedQuests;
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

/** Applies one submitted answer without depending on React or navigation. */
export function applyPracticeAnswer(previous: UserData, answer: PracticeAnswer, clock: PracticeAnswerClock): UserData {
  const { question, picked } = answer;
  const { now, today = new Date(now).toISOString().slice(0, 10) } = clock;
  const isCorrect = picked === (question.meaning || question.answer);

  // What a word is worth follows the word's own state, not the label on the
  // session it appeared in — a single daily session now mixes both kinds.
  const existingItem = previous.learningProgress?.[question.id];
  const rewardLists = nextRewardLists(previous, question.id, isCorrect, isItemDue(existingItem, now));

  // Keep the persisted transition and the UI/session summary on the same
  // single XP calculation path.
  const xpEarned = calculatePracticeAnswerXp(previous, answer, now);
  // Counted under this profile copy's own source so other copies' XP is never overwritten.
  const source = previous.counterSource ?? LEGACY_SOURCE;

  // The recall record is the single source of truth for both progress and
  // scheduling, so it is updated for every answer.
  const recordOutcome = clock.random ? createLearningOutcomeRecorder(clock.random) : recordLearningOutcome;
  const nextLearningProgress = {
    ...(previous.learningProgress || {}),
    [question.id]: recordOutcome(existingItem, isCorrect, today, now),
  };

  const intermediateState: UserData = {
    ...previous,
    ...addXp(previous, source, xpEarned),
    ...rewardLists,
    learningProgress: nextLearningProgress,
    dailyQuests: nextDailyQuests(previous, answer, isCorrect),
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
