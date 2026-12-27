import { cachedLevelMatchesBundle } from "../../src/content/catalogueIntegrity";
import { assert } from "../support/assertions";
import { allQuestions } from "../support/bundledCatalogue";

// A cache written under an older bundle must not override this one's words, so only an exact copy is used.
console.log("\nCached level validation:");

const bundled = allQuestions.filter(question => question.level === "A1").slice(0, 3);
const stored = () => JSON.parse(JSON.stringify(bundled)) as typeof bundled;
const changed = (field: "definitionEn" | "xp", value: string | number) =>
  stored().map((question, index) => index === 0 ? { ...question, [field]: value } : question);

assert(cachedLevelMatchesBundle(stored(), bundled), "A cache that went through JSON and equals the bundle is used");
assert(!cachedLevelMatchesBundle(changed("definitionEn", "an older definition"), bundled),
  "A cache whose English definition differs is rejected");
assert(!cachedLevelMatchesBundle(changed("xp", 999), bundled), "A cache whose XP differs is rejected");
assert(!cachedLevelMatchesBundle(stored().slice(1), bundled) && !cachedLevelMatchesBundle(stored(), bundled.slice(1)),
  "A cache with a missing or an extra word is rejected");
assert(!cachedLevelMatchesBundle([...stored().slice(0, 2), stored()[0]], bundled), "A cache with a repeated id is rejected");
assert(!cachedLevelMatchesBundle([], []), "An empty cache is never used");
const withUndefined = bundled.map((question, index) => index === 0 ? { ...question, hint: undefined } : question);
const fromJson = JSON.parse(JSON.stringify(withUndefined)) as typeof bundled;
assert(!("hint" in fromJson[0]) && cachedLevelMatchesBundle(fromJson, withUndefined),
  "A field the bundle leaves undefined may be absent from the cache");
const withNull = fromJson.map((question, index) => index === 0 ? { ...question, hint: null } : question) as typeof bundled;
assert(!cachedLevelMatchesBundle(withNull, withUndefined), "A null field is not the same as an absent one");
