import { upcomingReminders, latestPracticeDate, dailyReminderMessages, DAILY_REMINDER_PREFIX, isOwnedDailyReminder } from "../../src/domain/notifications/dailyReminders";
import { assert } from "../support/assertions";

for (const locale of ["tr", "en"] as const) {
  const messages = dailyReminderMessages(locale);
  assert(messages.length === 7 && new Set(messages.map(m => m.weekday)).size === 7 && messages.every(m => m.weekday >= 1 && m.weekday <= 7), `${locale}: one reminder for each weekday`);
  assert(messages.every(m => m.title && m.body && m.identifier.startsWith(DAILY_REMINDER_PREFIX)), `${locale}: every reminder has readable text and an owned identifier`);
  assert(new Set(messages.map(m => m.body)).size === 7, `${locale}: reminder text varies across the week`);
}
assert(isOwnedDailyReminder({ identifier: "legacy-id", content: { title: "Bahçen seni bekliyor 🌱", body: "Bugünkü kısa pratiğinle serini koru." } }), "Legacy daily reminder can be replaced without duplicates");
assert(!isOwnedDailyReminder({ identifier: "other-feature", content: { title: "Başka bildirim", body: "Güncelleme" } }), "Unrelated notifications are not cancelled");

const morning = new Date(2026, 10, 17, 8);
const reminders = upcomingReminders("tr", morning, 13, "2026-11-17");
assert(reminders[0].key === "2026-11-18" && reminders.every(item => item.date.getHours() === 13), "Practice today skips only today and respects the chosen local hour");
assert(upcomingReminders("en", morning, 13)[0].key === "2026-11-17", "An unpractised day still receives its reminder");
assert(upcomingReminders("en", morning, 7)[0].key === "2026-11-18", "Passed reminder time does not trigger a catch-up alert");
assert(latestPracticeDate({ practiceHistory: [], lastSkillPracticeDate: "2026-11-17" }) === "2026-11-17", "Skill-only practice also suppresses the reminder");
