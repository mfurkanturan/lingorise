import { localDayKey } from "../calendar";
import { daysBetween } from "../sync/clockAnomaly";

export interface StreakUpdateResult {
  newStreak: number;
  todayFormatted: string;
  isNewDay: boolean;
}

export function updateDailyStreak(
  lastActiveDate: string | undefined,
  currentStreak: number,
  today: Date
): StreakUpdateResult {
  const todayFormatted = localDayKey(today);

  if (!lastActiveDate) {
    return {
      newStreak: 1,
      todayFormatted,
      isNewDay: true,
    };
  }

  if (lastActiveDate === todayFormatted) {
    return {
      newStreak: Math.max(1, currentStreak),
      todayFormatted,
      isNewDay: false,
    };
  }

  const diffDays = daysBetween(lastActiveDate, todayFormatted);

  if (diffDays === 1) {
    return {
      newStreak: currentStreak + 1,
      todayFormatted,
      isNewDay: true,
    };
  }

  // A backward clock correction is not a missed day.
  if (diffDays <= 0) {
    return {
      newStreak: Math.max(1, currentStreak),
      todayFormatted,
      isNewDay: false,
    };
  }

  return {
    newStreak: 1,
    todayFormatted,
    isNewDay: true,
  };
}
