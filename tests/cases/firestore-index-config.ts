import fs from "node:fs";
import { UserData } from "../../src/domain/models/user";
import { assert } from "../support/assertions";

// The deploy accepts any field path, so a typo or a dropped exemption would only show as account
// documents near 40,000 index entries again. The lists are exact on purpose.
console.log("\nFirestore index configuration:");

interface Override { collectionGroup: string; fieldPath: string; indexes: unknown[] }
interface Composite { collectionGroup: string; queryScope: string; fields: { fieldPath: string; order: string }[] }
const config = JSON.parse(fs.readFileSync("firestore.indexes.json", "utf8")) as
  { indexes: Composite[]; fieldOverrides: Override[] };

const ACCOUNT_EXEMPTIONS: (keyof UserData)[] = [
  "dailyQuests", "dailyReviewXpIds", "everydayProgress", "favoriteWordIds", "favoritesChangedAt", "learningProgress",
  "practiceHistory", "productionAttempts", "questHistory", "rewardedQuestionIds", "settingsChangedAt",
  "solvedQuestionIds", "topicAssessments", "xpBySource",
];
const exempted = (group: string) => config.fieldOverrides
  .filter(override => override.collectionGroup === group).map(override => override.fieldPath).sort();

assert(config.fieldOverrides.every(override => Array.isArray(override.indexes) && override.indexes.length === 0),
  "Every field override turns indexing off");
assert(exempted("users").join() === ACCOUNT_EXEMPTIONS.join(), "The account document exempts exactly its large fields");
assert(exempted("progress").join() === "practiceHistory" && config.fieldOverrides.length === 15,
  "The progress document exempts its history, and no other collection has an override");
const composites = config.indexes.map(index => `${index.collectionGroup} ${index.queryScope}: ` +
  index.fields.map(field => `${field.fieldPath} ${field.order}`).join(", "));
assert(composites.join(" | ") === [
  "items COLLECTION: contentVersion ASCENDING, level ASCENDING, status ASCENDING, order ASCENDING",
  "items COLLECTION_GROUP: status ASCENDING, nextReviewAt ASCENDING",
  "dailyTasks COLLECTION: completedAt DESCENDING, status ASCENDING",
].join(" | "), "The three composite indexes keep their scope, fields, order and directions");
