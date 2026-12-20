import { en, tr } from "../../src/i18n/en";
import { formatTemplate } from "../../src/utils/formatters";
import { assert } from "../support/assertions";

assert(
  formatTemplate("{count} / {total} kelime", { count: 3, total: 20 }) === "3 / 20 kelime",
  "formatTemplate fills every named placeholder, numbers included"
);
assert(
  formatTemplate("{level} → {level}", { level: "A1" }) === "A1 → A1",
  "formatTemplate fills repeated placeholders"
);
assert(
  formatTemplate("Merhaba {name}, {unknown}", { name: "Ada" }) === "Merhaba Ada, {unknown}",
  "formatTemplate leaves placeholders without a value untouched"
);
for (const count of [0, 1, 5]) {
  const days = count === 1 ? "day" : "days";
  assert(formatTemplate(en.progress.activityCaption, { count }) === `Practised ${count} ${days} this week`,
    "Weekly activity agrees with the day count " + count);
  assert(formatTemplate(en.home.weekStripAccessibility, { streak: 3, count }).includes(`on ${count} ${days} this week`),
    "Spoken weekly activity agrees with the day count " + count);
  assert(formatTemplate(en.home.profileStreak, { count }) === `${count}-day streak` &&
    formatTemplate(tr.home.profileStreak, { count }) === `${count} gün seri`, "Localized streak " + count);
}
assert(formatTemplate(en.profile.guestMergeComparison, { guestWords: 1, accountWords: 2, additionalWords: 1 })
  .includes("Merging adds 1 word and"), "Independent counts select their own forms");
assert(formatTemplate("Sabit metin", {}) === "Sabit metin", "formatTemplate returns text without placeholders unchanged");
