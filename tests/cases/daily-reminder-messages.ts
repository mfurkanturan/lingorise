import { dailyReminderPlan, reminderDayKey, SKIPPED_WEEKDAY_WEEKS, latestPracticeDate, dailyReminderMessages, DAILY_REMINDER_PREFIX, isOwnedDailyReminder } from "../../src/domain/notifications/dailyReminders";
import { assert } from "../support/assertions";

for (const locale of ["tr", "en"] as const) {
  const messages = dailyReminderMessages(locale);
  assert(messages.length === 7 && new Set(messages.map(m => m.weekday)).size === 7 && messages.every(m => m.weekday >= 1 && m.weekday <= 7), `${locale}: one reminder for each weekday`);
  assert(messages.every(m => m.title && m.body && m.identifier.startsWith(DAILY_REMINDER_PREFIX)), `${locale}: every reminder has readable text and an owned identifier`);
  assert(new Set(messages.map(m => m.body)).size === 7, `${locale}: reminder text varies across the week`);
}
assert(isOwnedDailyReminder({ identifier: "legacy-id", content: { title: "Bahçen seni bekliyor 🌱", body: "Bugünkü kısa pratiğinle serini koru." } }), "Legacy daily reminder can be replaced without duplicates");
assert(!isOwnedDailyReminder({ identifier: "other-feature", content: { title: "Başka bildirim", body: "Güncelleme" } }), "Unrelated notifications are not cancelled");

function withTimeZone(zone: string, run: () => void): void {
  const original = Intl.DateTimeFormat().resolvedOptions().timeZone;
  process.env.TZ = zone;
  try { run(); } finally { process.env.TZ = original; }
}

const morning = new Date(2026, 10, 17, 8);
const morningKey = reminderDayKey(new Date(2026, 10, 17, 13));
const practised = dailyReminderPlan("tr", morning, 13, morningKey);
assert(practised.weekly.length === 6 && !practised.weekly.some(m => m.weekday === morning.getDay() + 1),
  "Practice today skips only today's weekday from the repeating reminders");
assert(practised.oneShots.length === SKIPPED_WEEKDAY_WEEKS
  && practised.oneShots[0].key === reminderDayKey(new Date(2026, 10, 24, 13))
  && practised.oneShots.every(item => item.date.getHours() === 13 && item.date.getDay() === morning.getDay()),
  "The skipped weekday resumes next week at the chosen local hour");
const unpractised = dailyReminderPlan("en", morning, 13);
assert(unpractised.weekly.length === 7 && unpractised.oneShots.length === 0,
  "An unpractised day keeps every weekly reminder, so reminders never run out");
assert(dailyReminderPlan("en", morning, 7, reminderDayKey(new Date(2026, 10, 17, 7))).weekly.length === 7,
  "A passed reminder time is not skipped again, so no weekday is lost");

withTimeZone("Europe/Istanbul", () => {
  // 01:00 in UTC+3 is still the previous day for clock.todayISO(); that is the day being practised.
  const night = new Date(2026, 10, 17, 0, 30);
  const plan = dailyReminderPlan("en", night, 1, "2026-11-16");
  assert(plan.weekly.length === 6 && plan.oneShots[0].key === "2026-11-23",
    "Reminder suppression uses the same UTC day as clock.todayISO()");
  assert(dailyReminderPlan("en", night, 1, "2026-11-17").weekly.length === 7,
    "A local calendar date does not suppress a reminder that falls on another app day");
});
assert(latestPracticeDate({ practiceHistory: [], lastSkillPracticeDate: "2026-11-17" }) === "2026-11-17", "Skill-only practice also suppresses the reminder");
