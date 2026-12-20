import { createQuestionCatalogue } from "../../src/application/catalogue";
import { createSessionBuilder } from "../../src/application/sessionBuilder";
import { applyDailyRollover } from "../../src/domain/gamification/dailyRollover";
import { recordLearningOutcome } from "../../src/domain/learning/mastery";
import { UserData } from "../../src/domain/models/user";
import { applyPracticeAnswer, calculatePracticeAnswerXp } from "../../src/domain/practice/answer";
import { dailyPlan, interleave } from "../../src/domain/practice/dailyPlan";
import { mergeUserData } from "../../src/domain/sync/progressMerge";
import { DEFAULT_USER_DATA, normalizeUserData } from "../../src/domain/user/normalization";
import { assert } from "../support/assertions";
import { getQuestionsByLevel } from "../support/bundledCatalogue";
import { DAY_MS } from "../support/learningFixtures";

const a1 = getQuestionsByLevel("A1");
const a2 = getQuestionsByLevel("A2");
const now = Date.UTC(2026, 10, 1, 12);
const today = new Date(now).toISOString().slice(0, 10);
const base: UserData = { ...DEFAULT_USER_DATA, lastActiveDate: today, practiceSessionSize: 5 };
const due = recordLearningOutcome(undefined, true, "2026-10-31", now - DAY_MS);
const random = { next: () => 0.5 };
const catalogue = createQuestionCatalogue([...a1, ...a2], "test");
const builder = createSessionBuilder(catalogue, random, { now: () => now });
const ids = (words: { id: string }[]) => words.map(q => q.id).join();

{
  const pool = getQuestionsByLevel("B2");
  const target = pool[0];
  const unfinished: UserData = {
    ...base, level: "B2", solvedQuestionIds: pool.map(q => q.id),
    rewardedQuestionIds: pool.slice(1).map(q => q.id),
  };
  const sessions = createSessionBuilder(createQuestionCatalogue(pool, "test"), random, { now: () => now });
  const solvedOnly = sessions.planDailySession(unfinished);
  assert(solvedOnly.freshCount === 1 && solvedOnly.questions[0].id === target.id,
    "A solved-only id without attempts or reward remains available");
  const missed = recordLearningOutcome(undefined, false, today, now - 1);
  const waiting = { ...unfinished, solvedQuestionIds: [], learningProgress: { [target.id]: missed } };
  const rolled = applyDailyRollover(waiting, today, now, pool);
  const retries = sessions.buildDailySession(rolled);
  assert(ids(retries) === target.id && rolled.dailyQuests.length === 1 && rolled.dailyQuests[0].target === 1,
    "A final B2 mistake is playable early with a reachable practice quest and no due quest");
  const after = applyPracticeAnswer(rolled, {
    question: retries[0], picked: target.meaning, xpReward: target.xp,
  }, { now });
  assert(after.dailyQuests[0].completed && after.rewardedQuestionIds.includes(target.id) &&
    after.learningProgress[target.id].nextReviewAt === missed.nextReviewAt &&
    after.learningProgress[target.id].repetitions === 0, "Early recovery earns credit without advancing spacing");
  const withFresh = { ...waiting, rewardedQuestionIds: pool.slice(2).map(q => q.id) };
  assert(ids(sessions.buildDailySession(withFresh)) === pool[1].id, "Fresh work takes precedence over early retries");
  const withDue = { ...waiting, learningProgress: { ...waiting.learningProgress, [pool[1].id]: due } };
  assert(ids(sessions.buildDailySession(withDue)) === pool[1].id, "Due work takes precedence over early retries");
}

{
  const [first, second, third, fourth] = a2.slice(0, 4).map(q => q.id).sort();
  const progress = {
    [third]: due, [second]: due, [first]: due,
    [fourth]: { ...due, intervalDays: 7, nextReviewAt: now - 20 * DAY_MS },
  };
  const reversed = Object.fromEntries(Object.entries(progress).reverse());
  const original = builder.buildDailySession({ ...base, learningProgress: progress });
  const reordered = builder.buildDailySession({ ...base, learningProgress: reversed });
  assert(ids(original) === ids(reordered), "Progress insertion order cannot affect a seeded session");
  assert(ids(original.filter(q => q.level === "A2")) === [second, first].join(),
    "Interval beats overdue time, id breaks exact ties, and the stronger selected review opens");
  const fresh = builder.buildDailySession(base);
  assert(ids(original.filter(q => q.level === "A1")) === ids(fresh.slice(0, 3)),
    "Interleaving keeps the curriculum sequence among fresh words");
  assert(interleave(["weak", "strong"], ["a", "b", "c", "d", "e", "f"]).join() === "strong,a,b,c,weak,d,e,f",
    "Sparse reviews are evenly distributed");
  assert(interleave(["a", "b", "c"], ["1", "2", "3"]).join() === "c,1,a,2,b,3",
    "Equal halves alternate, starting with the strongest selected review");

  const delayed = { ...due, nextReviewAt: now + 1, correctCount: 0, wrongCount: 1, repetitions: 0 };
  const attempted = { ...base, learningProgress: { [a1[0].id]: delayed } };
  assert(dailyPlan(attempted, [a1[0]], now).freshCount === 0, "An early mistake is never classified as new");
  const mistakes = Object.fromEntries(a1.slice(0, 6).map(q => [q.id, { ...delayed, nextReviewAt: now }]));
  const plan = dailyPlan({ ...base, learningProgress: mistakes }, a1, now);
  assert(plan.reviews.length === 2 && plan.freshWords.every(q => !mistakes[q.id]),
    "Unrewarded mistakes outside the review cap cannot leak into the new share");
}

{
  const question = a1[0];
  const id = question.id;
  const answer = { question, picked: question.meaning || question.answer || "", xpReward: question.xp || 10 };
  const clean = { responseTimeMs: 7999, attemptNumber: 1 };
  const fast = { ...answer, quality: clean };
  const first = applyPracticeAnswer(base, fast, { now });
  const item = first.learningProgress[id];
  assert(item.repetitions === 1 && item.intervalDays === 7 && item.nextReviewAt === now + 7 * DAY_MS &&
    item.status === "learning", "A clean first answer in 7999 ms starts at seven days with one recall");
  assert(first.xp - base.xp === calculatePracticeAnswerXp(base, fast, now), "Fast first recall preserves preview XP");
  for (const ordinary of [
    answer, { ...fast, quality: { ...clean, responseTimeMs: 8000 } },
    { ...fast, quality: { ...clean, attemptNumber: 2 } },
    { ...fast, quality: { ...clean, usedHint: true } }, { ...fast, xpReward: answer.xpReward - 2 },
  ]) {
    const result = applyPracticeAnswer(base, ordinary, { now });
    assert(result.learningProgress[id].nextReviewAt === now + DAY_MS, "Missing, slow, retry or hinted recall gets one day");
    assert(result.xp === calculatePracticeAnswerXp(base, ordinary, now), "Ordinary recall preserves preview XP");
  }
  const wrong = applyPracticeAnswer(base, { ...fast, picked: "wrong" }, { now });
  const recovered = applyPracticeAnswer(wrong, fast, { now: wrong.learningProgress[id].nextReviewAt });
  assert(recovered.learningProgress[id].intervalDays === 1, "A previous mistake rules out fast first recall");
  const second = applyPracticeAnswer(first, fast, { now: item.nextReviewAt, random: () => 0 });
  const next = second.learningProgress[id];
  assert(next.intervalDays > 7 && next.repetitions === 2 && next.status === "review",
    "The second spaced recall grows past seven days even at minimum jitter and is still unmastered");
  const third = applyPracticeAnswer(second, fast, { now: next.nextReviewAt, random: random.next });
  assert(third.learningProgress[id].status === "mastered", "The third spaced recall earns mastery");
}

{
  const pool = a1.slice(0, 10);
  const learningProgress = Object.fromEntries(pool.map(q => [q.id, due]));
  const reviewOnly = { ...base, practiceSessionSize: 10 as const, learningProgress };
  const target = (state: UserData) => state.dailyQuests.find(q => q.id === "quest_daily_practice")!;
  for (const available of [0, 1, 2, 3, 5, 10]) {
    const words = pool.slice(0, available);
    const rolled = applyDailyRollover(reviewOnly, today, now, words);
    const expected = Math.max(1, Math.min(available, 5));
    assert(target(rolled).target === expected && target(normalizeUserData(rolled)).target === expected,
      "Rollover and reload retain the playable review-only target for " + available + " due words");
  }
  const mixed = applyDailyRollover(base, today, now, pool.slice(0, 2));
  assert(target(normalizeUserData({ ...mixed, schemaVersion: 2 })).target === base.practiceSessionSize,
    "Explicit v2 profiles still migrate their old two-answer quest");
  assert(target(mixed).target === 2, "A short fresh session caps the target");
  const short = applyDailyRollover(reviewOnly, today, now, [...pool, a1[10]]);
  assert(target(short).target === 6, "A single fresh word and five reviews cap a mixed target at six");
  const full = applyDailyRollover({ ...base, practiceSessionSize: 10 }, today, now, pool);
  const partial = { ...full, dailyQuests: full.dailyQuests.map(q => ({ ...q, current: 3 })) };
  for (const [local, remote] of [[short, partial], [partial, short]]) {
    const merged = target(mergeUserData(local, remote, new Date(now)));
    assert(merged.target === 6 && merged.current === 3 && !merged.completed,
      "Same-day merge keeps the smaller target and richer progress in both directions");
  }
  const completed = target(mergeUserData(partial, mixed, new Date(now)));
  assert(completed.target === 2 && completed.current === 2 && completed.completed,
    "Merged progress is bounded by the reachable target and completes it");
}

// One daily session, with a seeded 20% error rate and varied recall speeds.
{
  let seed = 42;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let time = now;
  const sessions = createSessionBuilder(catalogue, { next }, { now: () => time });
  let state: UserData = { ...base, practiceSessionSize: 20 };
  let misses = 0;
  let days = 0;
  const met = new Set<string>();
  while (days < 42 && met.size < a1.length) {
    time = now + days * DAY_MS;
    const date = new Date(time).toISOString().slice(0, 10);
    state = applyDailyRollover(state, date, time, a1);
    const plan = sessions.planDailySession(state);
    assert(plan.reviewCount <= 10 && state.dailyQuests[0].target === plan.questions.length,
      "The daily mix leaves room for new words and matches the quest on day " + (days + 1));
    for (const question of plan.questions) {
      met.add(question.id);
      const wrong = next() < 0.2;
      if (wrong) misses++;
      state = applyPracticeAnswer(state, {
        question, picked: wrong ? "wrong" : question.meaning || question.answer || "", xpReward: question.xp || 10,
        quality: { responseTimeMs: Math.floor(next() * 12000), attemptNumber: 1 },
      }, { now: time, random: next });
    }
    days++;
  }
  assert(misses > 0 && days > 14 && a1.every(q => met.has(q.id)),
    "Seeded learner met all " + a1.length + " A1 words in " + days + " days with " + misses + " misses");
}
