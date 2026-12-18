import { LESSON_CATALOGUE } from "../../src/content/lessonCatalogue";
import { nextUnitStage, recommendedUnit, reviewDue, stageKey } from "../../src/domain/learning/everydayUnits";
import { grammarHint, matchesGrammarAnswer } from "../../src/domain/learning/grammarFeedback";
import { unitStages } from "../../src/domain/models/lessons";
import { mergeCounts } from "../../src/domain/sync/sourceCounters";
import { mergeUserData } from "../../src/domain/sync/progressMerge";
import { normalizeUserData } from "../../src/domain/user/normalization";
import { assert } from "../support/assertions";

const { everydayUnits } = LESSON_CATALOGUE;
for (const unit of everydayUnits) {
  const history: Record<string, number> = {};
  for (const stage of unitStages) {
    assert(nextUnitStage(unit, history) === stage, unit.id + " resumes at " + stage);
    history[stageKey(unit, stage)] = 1000;
  }
  assert(!nextUnitStage(unit, history), unit.id + " finished after reading");
  assert(unit.passage.includes(unit.evidence), unit.id + " clue belongs to the story");
  assert(!reviewDue(unit, history, 1001) && reviewDue(unit, history, 1000 + 3 * 86400000), unit.id + " grammar recall after three days");
  history[stageKey(unit, "review")] = 1002;
  assert(!reviewDue(unit, history, 1000 + 4 * 86400000), unit.id + " reviewed once");
}
const partial = { "cafe.words": 1000 };
assert(recommendedUnit(everydayUnits, partial)?.id === "cafe", "Home resumes an in-progress unit chosen in Practice");
assert(mergeCounts(partial, {"meet.words":2000})["cafe.words"] === 1000, "Merge keeps independent unit steps");
assert(grammarHint("Does she walks?", {tr:"",en:""}).en.includes("base verb"), "Does + inflected verb gets a specific hint");
assert(matchesGrammarAnswer("  this room is MORE comfortable than that room. ", ["This room is more comfortable than that room"]), "Grammar answers ignore case, spacing and final punctuation");

const stored = normalizeUserData({ reminderHour: 24, everydayProgress: { "meet.words": 5 }, lastSkillPracticeDate: 7 as unknown as string });
assert(stored.reminderHour === 19, "Out-of-range reminder hour falls back to the default evening hour");
assert(normalizeUserData({ reminderHour: 8 }).reminderHour === 8, "A valid reminder hour is kept");
assert(stored.everydayProgress?.["meet.words"] === 5, "Stored unit progress survives normalisation");
assert(stored.lastSkillPracticeDate === "", "A malformed skill practice date is dropped");

const local = normalizeUserData({ everydayProgress: { "meet.words": 1000 }, lastSkillPracticeDate: "2026-12-01" });
const remote = normalizeUserData({ everydayProgress: { "cafe.words": 2000 }, lastSkillPracticeDate: "2026-12-03" });
const merged = mergeUserData(local, remote, new Date("2026-12-04T12:00:00Z"));
assert(merged.everydayProgress?.["meet.words"] === 1000 && merged.everydayProgress?.["cafe.words"] === 2000, "Unit progress from both devices is kept after sync");
assert(merged.lastSkillPracticeDate === "2026-12-03", "The later skill practice date wins after sync");
