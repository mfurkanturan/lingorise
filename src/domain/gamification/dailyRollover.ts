import { practiceDay } from "../calendar";
import { UserData } from "../models/user";
import { dailyPlan, DailyQuestion } from "../practice/dailyPlan";
import { archiveDailyQuests, createDailyQuests } from "./badges";

import { updateDailyStreak } from "./streak";

/** Keeps quest history bounded while still covering several months of days. */
const QUEST_HISTORY_LIMIT = 120;

/**
 * Turns the page on a new day: files the closing day's completed quests into
 * history, issues fresh quests sized to the available session, and
 * clears the per-day review XP guard.
 *
 * Without this the quest list stays permanently completed after day one and
 * the whole daily loop — home screen included — freezes.
 */
export function applyDailyRollover(
  previous: UserData, todayFormatted: string, now: number, questions: readonly DailyQuestion[],
): UserData {
  return startDay(previous, todayFormatted, now, questions).data;
}

export function questsForDay(user: UserData, questions: readonly DailyQuestion[], now: number) {
  const { reviews, freshCount, pendingReviewsAtOpen } = dailyPlan(user, questions, now);
  const dailyQuests = createDailyQuests(reviews.length + freshCount, pendingReviewsAtOpen > 0);
  return { dailyQuests, pendingReviewsAtOpen };
}

function startDay(
  previous: UserData, todayFormatted: string, now: number, questions: readonly DailyQuestion[],
) {
  const closingDate = previous.lastActiveDate || todayFormatted;
  const archived = archiveDailyQuests(previous.dailyQuests || [], closingDate);
  const { dailyQuests, pendingReviewsAtOpen } = questsForDay(previous, questions, now);
  const data: UserData = {
    ...previous,
    dailyQuests,
    dailyReviewXpIds: [],
    questHistory: [...(previous.questHistory || []), ...archived].slice(-QUEST_HISTORY_LIMIT),
  };
  return { data, pendingReviewsAtOpen };
}

export interface RolloverResult {
  pendingReviewsAtOpen: number;
  data: UserData;
  isNewDay: boolean;
  todayFormatted: string;
}

/**
 * Recomputes `streak`/`lastActiveDate` against the device's actual current
 * date and starts a new day only if one genuinely passed — the one
 * normalization step that must run on any `UserData` BEFORE it can
 * participate in a cross-device merge (DATA-QA-006). Without this, a
 * long-unopened device's frozen-stale `streak` can be merged (via
 * `MONOTONIC_MAX_NUMBER`) against a correctly-decayed remote value, and the
 * merge's own `lastActiveDate` update then masks the gap from ever being
 * detected afterwards — the stale streak is resurrected and persists.
 *
 * Used by every entry point that reads persisted `UserData` before it can
 * influence canonical state: `useUserProgress`'s `init()`/`refresh()`, and
 * `AppBootstrap`'s sign-in merge.
 */
export function rolloverToToday(
  data: UserData, today: Date, questions: readonly DailyQuestion[],
): RolloverResult {
  const streakResult = updateDailyStreak(data.lastActiveDate, data.streak, today);
  const rolled = streakResult.isNewDay
    ? startDay(data, streakResult.todayFormatted, today.getTime(), questions)
    : { data, pendingReviewsAtOpen: 0 };
  return {
    data: {
      ...rolled.data,
      streak: streakResult.newStreak,
      lastActiveDate: practiceDay(streakResult.todayFormatted, data.lastActiveDate),
    },
    pendingReviewsAtOpen: rolled.pendingReviewsAtOpen,
    isNewDay: streakResult.isNewDay,
    todayFormatted: streakResult.todayFormatted,
  };
}
