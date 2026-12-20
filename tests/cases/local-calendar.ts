import { localDayKey } from "../../src/domain/calendar";
import { createDailyQuests } from "../../src/domain/gamification/badges";
import { rolloverToToday } from "../../src/domain/gamification/dailyRollover";
import { dailyReminderPlan } from "../../src/domain/notifications/dailyReminders";
import { applyPracticeAnswer } from "../../src/domain/practice/answer";
import { mergeUserData } from "../../src/domain/sync/progressMerge";
import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { buildWeekStrip } from "../../src/features/home/weekStripModel";
import { buildActivityHeatmap } from "../../src/features/progress/activityHeatmapModel";
import { assert } from "../support/assertions";
import { getQuestionsByLevel } from "../support/bundledCatalogue";

const question = getQuestionsByLevel("A1")[0];
const answer = { question, picked: question.meaning || question.answer || "", xpReward: 10 };
const originalZone = process.env.TZ;
try {
  for (const [zone, offset] of [
    ["Europe/Istanbul", "+03:00"], ["America/Bogota", "-05:00"], ["Pacific/Apia", "+13:00"],
  ]) {
    process.env.TZ = zone;
    for (const time of ["00:30", "23:30"]) {
      const date = new Date(`2026-01-01T${time}:00${offset}`);
      const result = applyPracticeAnswer(DEFAULT_USER_DATA, answer, { now: date.getTime() });
      assert(localDayKey(date) === "2026-01-01" && result.practiceHistory[0].date === "2026-01-01",
        `${zone} ${time} credits the local practice day`);
      const plan = dailyReminderPlan("en", date, 1, "2026-01-01");
      assert(plan.weekly.length === (time === "00:30" ? 6 : 7), `${zone} ${time} skips only today's reminder`);
    }
  }

  process.env.TZ = "America/New_York";
  for (const [sunday, monday, hours] of [
    ["2026-03-08", "2026-03-09", 23], ["2026-11-01", "2026-11-02", 25],
  ] as const) {
    const start = new Date(sunday + "T00:30:00");
    const end = new Date(monday + "T00:30:00");
    const profile = { ...DEFAULT_USER_DATA, streak: 3, lastActiveDate: sunday };
    const rolled = rolloverToToday(profile, end, []);
    assert(end.getTime() - start.getTime() === hours * 3600000 && rolled.data.streak === 4,
      `A ${hours}-hour day advances the streak once`);
    const weeks = buildActivityHeatmap(monday, [], 2);
    assert(weeks[0].days[6].date === sunday && weeks[1].days[0].isToday &&
      buildWeekStrip(sunday, [], [])[6].isToday, `Calendar grids stay aligned across a ${hours}-hour day`);
  }

  const west = new Date("2026-01-01T23:30:00-05:00");
  const ahead = {
    ...DEFAULT_USER_DATA, streak: 8, lastActiveDate: "2026-01-02", dailyReviewXpIds: ["east"],
    dailyQuests: createDailyQuests(2, false).map(q => ({ ...q, current: q.target, completed: true })),
    practiceHistory: [{ date: "2026-01-02", answers: 2, correct: 1, xp: 10 }],
  };
  const rolled = rolloverToToday(ahead, west, []);
  const practiced = applyPracticeAnswer(rolled.data, answer, { now: west.getTime() });
  assert(!rolled.isNewDay && rolled.data.dailyQuests === ahead.dailyQuests && rolled.data.streak === 8 &&
    practiced.practiceHistory.length === 1 && practiced.practiceHistory[0].answers === 3,
    "Travel keeps the open quests, streak and history entry");
  const local = {
    ...DEFAULT_USER_DATA, streak: 7, lastActiveDate: "2026-01-01", dailyReviewXpIds: ["west"],
    dailyQuests: createDailyQuests(2, false),
  };
  for (const merged of [mergeUserData(local, practiced, west), mergeUserData(practiced, local, west)]) {
    const caughtUp = rolloverToToday(merged, new Date(2026, 0, 2), []);
    assert(!caughtUp.isNewDay && caughtUp.data.streak === 8 && merged.practiceHistory.length === 1 &&
      ["west", "east"].every(id => caughtUp.data.dailyReviewXpIds.includes(id)),
      "Sync preserves both guards through catch-up in either merge order");
    assert(caughtUp.data.dailyQuests.length === 1 && caughtUp.data.dailyQuests[0].completed &&
      caughtUp.data.questHistory.length === 0, "Sync and catch-up neither reissue nor archive completed quests");
    const next = rolloverToToday(caughtUp.data, new Date(2026, 0, 3), []);
    assert(next.isNewDay && next.data.streak === 9 && !next.data.dailyReviewXpIds.length,
      "The first day beyond the stored date rolls normally");
  }
} finally {
  if (originalZone === undefined) delete process.env.TZ;
  else process.env.TZ = originalZone;
}
