import { getQuestionsByLevel } from "../support/bundledCatalogue";
import { randomizeDistractors } from "../../src/domain/practice/distractors";
import { assert } from "../support/assertions";

// 43. Distractors are drawn fresh per session, not fixed at content-authoring
// time (roadmap Birim 10.1)
console.log("\n43. Randomized Distractors (roadmap Birim 10.1):");
{
  const a1Pool = getQuestionsByLevel("A1");
  const target = { ...a1Pool.find((q) => q.word === "quiet")!, editorialStatus: "needs_review" as const };
  const originalDecoys = [...target.wrongOptions];

  const firstSample = randomizeDistractors(target, a1Pool);
  assert(firstSample.wrongOptions.length === 3, "Session questions add a third decoy");
  assert(!firstSample.wrongOptions.includes(target.meaning), "The correct meaning never appears among resampled decoys");
  assert(new Set(firstSample.wrongOptions).size === firstSample.wrongOptions.length, "Resampled decoys are never duplicated within one question");

  const seenDecoySets = new Set<string>();
  for (let i = 0; i < 20; i += 1) {
    const resampled = randomizeDistractors(target, a1Pool);
    seenDecoySets.add(resampled.wrongOptions.slice().sort().join("|"));
  }
  assert(
    seenDecoySets.size > 1,
    `Across 20 resamples, the decoy set actually varies (saw ${seenDecoySets.size} distinct combinations) — content is no longer deterministic`
  );

  const reversedTarget = { ...target, word: target.meaning, meaning: target.word, mode: "PICK_THE_WORD" as const };
  const reverse = randomizeDistractors(reversedTarget, a1Pool);
  assert(reverse.wrongOptions.length === 3 && reverse.wrongOptions.every(option =>
    option !== target.word && a1Pool.some(q => q.word === option)),
    "English-answer decoys come from the full level");

  // A too-small candidate pool must never crash or return fewer decoys than authored.
  const tinyPool = [target];
  const fallback = randomizeDistractors(target, tinyPool);
  assert(
    fallback.wrongOptions.length === originalDecoys.length,
    "When the pool is too small to safely resample, the authored decoys are kept rather than shrinking the option count"
  );
}


console.log("\nDecoys match the word class, and hints do not leak the answer:");
{
  const a1Questions = getQuestionsByLevel("A1");
  const target = a1Questions.find((q) => q.word === "lunch")!;
  const nounMeanings = new Set(a1Questions.filter((q) => q.partOfSpeech === "noun").map((q) => q.meaning));
  const decoys = Array.from({ length: 20 }, () => randomizeDistractors(target, a1Questions).wrongOptions).flat();
  assert(decoys.every((meaning) => nounMeanings.has(meaning)), "A noun only gets noun decoys");

  const all = [...a1Questions, ...getQuestionsByLevel("A2")];
  assert(!all.some((q) => /konusunda/.test(q.hint || "")), "No hint is the old topic boilerplate");
  const leaks = all.filter((q) => q.hint?.startsWith("Örnek cümle") && new RegExp(`\\b${q.word}\\b`, "i").test(q.hint));
  assert(leaks.length === 0, "A cloze hint never contains the target word");
}
