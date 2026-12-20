import { createQuestionCatalogue } from "../../src/application/catalogue";
import { createLearningCatalogue } from "../../src/application/learningCatalogue";
import { createProgressLearningActions } from "../../src/application/progressLearningActions";
import { createSessionBuilder } from "../../src/application/sessionBuilder";
import { createSessionCommands } from "../../src/application/sessionCommands";
import { createDailyQuests } from "../../src/domain/gamification/badges";
import { applyDailyRollover } from "../../src/domain/gamification/dailyRollover";
import { UserData } from "../../src/domain/models/user";
import { MeaningMatchQuestion } from "../../src/domain/models/content";
import { applyPracticeAnswer, calculatePracticeAnswerXp } from "../../src/domain/practice/answer";
import { RELEARN_DELAY_MS } from "../../src/domain/review/spacedRepetition";
import { getQuestionsByLevel } from "../support/bundledCatalogue";
import { DAY_MS, buildDailySession } from "../support/learningFixtures";
import { recordLearningOutcome } from "../../src/domain/learning/mastery";
import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { assert } from "../support/assertions";

console.log("\n27. Daily practice with scheduled reviews:");
export const a1Pool = getQuestionsByLevel("A1");

export const noDueSession = buildDailySession({ ...DEFAULT_USER_DATA, practiceSessionSize: 5 });
assert(noDueSession.length === 5, "A fresh learner's session fills up to the chosen size");

const alreadyMetButNotDue = {
  ...recordLearningOutcome(undefined, true, "2026-08-01", 1),
  nextReviewAt: Date.now() + 30 * DAY_MS,
};
const noRepeatSession = buildDailySession({
  ...DEFAULT_USER_DATA,
  practiceSessionSize: 10,
  rewardedQuestionIds: [a1Pool[0].id],
  solvedQuestionIds: [a1Pool[0].id],
  learningProgress: { [a1Pool[0].id]: alreadyMetButNotDue },
});
assert(
  !noRepeatSession.some((q) => q.id === a1Pool[0].id),
  "A word already met stays out of new-word practice until it is due"
);
assert(
  noRepeatSession.length === 10,
  "Solving 1 word in a 10-word lesson still yields a full 10-word session instead of dropping to 9"
);

for (const size of [5, 10, 20, 30] as const) {
  for (const solvedCount of [0, 1, 5, 6, 10, 15, 40]) {
    const firstTopicPool = a1Pool.filter((q) => q.topicId === "a1.people_identity");
    const solvedSlice = firstTopicPool.slice(0, solvedCount).map((q) => q.id);
    const session = buildDailySession({
      ...DEFAULT_USER_DATA,
      practiceSessionSize: size,
      rewardedQuestionIds: solvedSlice,
      solvedQuestionIds: solvedSlice,
    });
    assert(
      session.length === size,
      `Session size ${size} returns exactly ${size} words after ${solvedCount} words solved (got ${session.length})`
    );
  }
}

const epoch = Date.UTC(2026, 11, 1);
let now = epoch;
const clock = {
  now: () => now, nowDate: () => new Date(now), todayISO: () => new Date(now).toISOString().slice(0, 10),
  wallNow: () => now, sleep: async () => {},
};
const random = { next: () => 0.5 };
const other = getQuestionsByLevel("A2");
const catalogue = createQuestionCatalogue([...a1Pool, ...other], "test");
const builder = createSessionBuilder(catalogue, random, clock);
const correct = (question: MeaningMatchQuestion) => ({
  question, picked: question.meaning || question.answer || "", xpReward: 10,
});
const base: UserData = { ...DEFAULT_USER_DATA, practiceSessionSize: 5 };
const due = recordLearningOutcome(undefined, true, "2026-11-30", epoch - DAY_MS);
const missed = recordLearningOutcome(undefined, false, "2026-11-30", epoch - RELEARN_DELAY_MS);
const backlog = other.slice(0, 200);
const mixed: UserData = {
  ...base, rewardedQuestionIds: backlog.map(q => q.id),
  learningProgress: {
    missing: { ...due, nextReviewAt: 1 },
    [a1Pool[0].id]: missed,
    ...Object.fromEntries(backlog.map((q, i) => [q.id, { ...due, nextReviewAt: epoch - i - 1 }])),
  },
};
for (const size of [5, 10, 20, 30] as const) {
  const plan = builder.planDailySession({ ...mixed, practiceSessionSize: size });
  const cap = Math.floor(size / 2);
  assert(plan.reviewCount === cap && plan.freshCount === size - cap, "Review cap rounds down at size " + size);
  const selected = plan.questions.filter(q => mixed.learningProgress[q.id]);
  const expected = backlog.slice(-(cap - 1)).reverse().map(q => q.id);
  assert(selected.map(q => q.id).join() === [expected.pop(), a1Pool[0].id, ...expected].join(),
    "A recent lapse outranks older successes, with the strongest selected word first at size " + size);
  assert(plan.questions.every((q, i) => Boolean(mixed.learningProgress[q.id]) ===
    selected.some((_, j) => Math.round(j * size / cap) === i)), "Even review spacing at size " + size);
  assert(plan.questions.filter(q => !mixed.learningProgress[q.id]).every(q => q.level === "A1"),
    "Fresh words come from the active level");
}
const short = builder.planDailySession({ ...mixed, rewardedQuestionIds: [...mixed.rewardedQuestionIds,
  ...a1Pool.slice(1).map(q => q.id)] });
assert(short.reviewCount === 3 && short.freshCount === 0, "Review-only sessions round half up");
const oneFresh = builder.planDailySession({ ...mixed, rewardedQuestionIds: [...mixed.rewardedQuestionIds,
  ...a1Pool.slice(2).map(q => q.id)] });
assert(oneFresh.reviewCount === 2 && oneFresh.questions.length === 3 && oneFresh.questions[1].id === a1Pool[1].id,
  "One remaining fresh word still enforces the mixed-session cap");

const single = { ...base, learningProgress: { [a1Pool[0].id]: missed } };
let counts = "";
const commands = createSessionCommands(builder, createLearningCatalogue(catalogue, random), (name, params) => {
  if (name === "practice_session_started" && "reviewCount" in params) {
    counts = [params.reviewCount, params.freshCount].join("/");
  }
}, () => single.learningProgress);
const session = commands.practice(single)!;
assert(session.length === 5 && session[0].id === a1Pool[0].id && new Set(session.map(q => q.id)).size === 5,
  "A due unrewarded mistake appears once as a review and unused slots become new words");
assert(counts === "1/4", "Practice telemetry reports the actual review and fresh split");
const questionsForRollover = catalogue.getAllQuestions();
let learner = applyDailyRollover(single, clock.todayISO(), now, questionsForRollover);
for (const question of session) {
  const before = learner;
  const answer = correct(question);
  learner = applyPracticeAnswer(before, answer, { now });
  assert(learner.xp - before.xp === calculatePracticeAnswerXp(before, answer, now), "Quest XP matches preview");
}
assert(learner.dailyQuests.length === 2 && learner.dailyQuests.every(q => q.completed) && learner.xp === 100,
  "One mixed session completes both rollover quests and pays both bonuses");

const question = a1Pool[0];
const id = question.id;
const known = { ...base, rewardedQuestionIds: [id], learningProgress: { [id]: due },
  dailyQuests: createDailyQuests(5, true) };
for (const sessionMode of ["EXAM", "CHECKPOINT", "PRACTICE"] as const) {
  const answer = { ...correct(question), sessionMode };
  const early = applyPracticeAnswer(known, answer, { now: epoch - 1 });
  const item = early.learningProgress[id];
  assert(item.attempts === 2 && item.correctCount === 2 && item.lastAnsweredAt === epoch - 1 &&
    item.repetitions === due.repetitions && item.distinctCorrectDays === due.distinctCorrectDays &&
    item.lastCorrectDate === due.lastCorrectDate && item.intervalDays === due.intervalDays &&
    item.easeFactor === due.easeFactor && item.nextReviewAt === due.nextReviewAt,
    sessionMode + " early recall records activity without moving the schedule");
  assert(early.xp === 0 && early.dailyQuests.every(q => !q.current), "Early known words earn no XP or quests");
  if (sessionMode !== "PRACTICE") {
    const assessed = applyPracticeAnswer(known, answer, { now });
    assert(assessed.dailyQuests.every(q => !q.current), "Due assessment answers skip both quests");
  }
}
const reviewed = applyPracticeAnswer(known, correct(question), { now });
assert(reviewed.dailyQuests.every(q => q.current === 1) && reviewed.xp === 25,
  "A known due word advances both quests and earns review XP plus the review bonus");
const earlyWrong = applyPracticeAnswer(known, { ...correct(question), picked: "wrong" }, { now: epoch - 1 });
assert(earlyWrong.learningProgress[id].nextReviewAt === epoch - 1 + RELEARN_DELAY_MS &&
  earlyWrong.learningProgress[id].repetitions === 0 && earlyWrong.learningProgress[id].easeFactor < due.easeFactor,
  "Wrong answers still reset spacing before the deadline");
const retry = applyPracticeAnswer(single, correct(question), { now: epoch - 1 }).learningProgress[id];
assert(retry.consecutiveWrongCount === 0 && retry.repetitions === 0 && retry.nextReviewAt === epoch,
  "Immediate correction ends the wrong streak and keeps the relearn time");

for (const initial of [known, { ...base, dailyQuests: createDailyQuests(5, true) }]) {
  now = epoch;
  let state = applyPracticeAnswer(initial, correct(question), { now });
  const actions = createProgressLearningActions(update => { state = update(state); }, {
    clock, random, telemetry: { track: () => {}, clear: async () => {} },
  });
  actions.bookmarkQuestion(id);
  now += RELEARN_DELAY_MS - 1;
  assert(!builder.buildDailySession(state).some(q => q.id === id), "Reminder waits for its scheduled time");
  now++;
  assert(builder.buildDailySession(state)[0].id === id, "Bookmarked word returns at the exact injected deadline");
  const repeat = applyPracticeAnswer(state, correct(question), { now });
  assert(repeat.xp === state.xp && repeat.dailyQuests.every((q, i) => q.current === state.dailyQuests[i].current),
    "A second due answer cannot farm word XP or either quest");
}

now = epoch;
for (const includeExisting of [false, true]) {
  const learningProgress: UserData["learningProgress"] = { retired: { ...due, nextReviewAt: epoch - 1 } };
  if (includeExisting) learningProgress[other[0].id] = due;
  let state = applyDailyRollover({ ...base, learningProgress }, "2026-12-01", epoch, questionsForRollover);
  assert(state.dailyQuests.some(q => q.id === "quest_daily_review") === includeExisting,
    "Only a playable due word triggers the review quest, including across levels");
  const questions = builder.buildDailySession(state);
  assert(questions.length === 5 && questions.every(q => q.id !== "retired"), "Retired ids cannot use a session slot");
  for (const q of questions) state = applyPracticeAnswer(state, correct(q), { now: epoch });
  assert(state.dailyQuests.length === (includeExisting ? 2 : 1) && state.dailyQuests.every(q => q.completed),
    "A full daily session completes every quest despite orphaned progress");
  assert(state.learningProgress.retired === learningProgress.retired, "Older devices retain the retired word record");
}

const pool = a1Pool.slice(0, 5);
const small = createSessionBuilder(createQuestionCatalogue(pool, "test"), random, clock);
let simulation = base;
for (const day of [0, 1, 2, 3, 4]) {
  now = epoch + day * DAY_MS;
  simulation = applyDailyRollover(simulation, clock.todayISO(), now, pool);
  const expected = [[5], [3, 2], [], [], [3, 2]][day];
  for (const count of expected) {
    const questions = small.buildDailySession(simulation);
    assert(questions.length === count, "Daily session follows spacing on day " + day);
    for (const q of questions) simulation = applyPracticeAnswer(simulation, correct(q), { now, random: random.next });
  }
  assert(small.buildDailySession(simulation).length === 0, "No padding after the last due word on day " + day);
}
assert(pool.every(q => simulation.learningProgress[q.id].status === "mastered"),
  "Correct daily practice on due days masters every word");
