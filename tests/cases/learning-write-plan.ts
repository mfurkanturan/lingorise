import { LearningItemProgress } from "../../src/domain/models/user";
import { MAX_RECORD_STAMPS, planLearningWrite } from "../../src/domain/sync/learningWrite";
import { assert } from "../support/assertions";

console.log("\nLearning record writes (field transforms and removals):");

const STAMP = "STAMP", REMOVE = "REMOVE";
const sentinels = { stamp: () => STAMP, remove: () => REMOVE };
type Records = Record<string, LearningItemProgress>;

const word = (attempts: number): LearningItemProgress => ({
  status: "learning", attempts, correctCount: attempts, wrongCount: 0, repetitions: attempts,
  distinctCorrectDays: 1, lastCorrectDate: "2026-08-24", intervalDays: 1, easeFactor: 2.5,
  nextReviewAt: 1000, lastAnsweredAt: 500,
});
const words = (count: number) => Object.fromEntries(
  Array.from({ length: count }, (_, i) => [`w${String(i).padStart(4, "0")}`, word(1)]));
const count = (writes: Record<string, Record<string, unknown>>, sentinel: string) =>
  Object.values(writes).flatMap(fields => Object.values(fields)).filter(value => value === sentinel).length;

/** Applies a write the way a merge into the document does; a stamp becomes the given server time. */
function apply(server: Records, writes: Record<string, Record<string, unknown>>, time: number): Records {
  const next: Records = { ...server };
  for (const [id, fields] of Object.entries(writes)) {
    const record: Record<string, unknown> = { ...next[id] };
    for (const [field, value] of Object.entries(fields)) {
      if (value === REMOVE) delete record[field];
      else record[field] = value === STAMP ? time : value;
    }
    next[id] = record as unknown as LearningItemProgress;
  }
  return next;
}

const local = words(1105);
const first = planLearningWrite(local, {}, sentinels);
assert(MAX_RECORD_STAMPS + 2 <= 500, "Word stamps and the two document stamps stay within 500 transforms");
assert(first.stamps === MAX_RECORD_STAMPS && count(first.writes, STAMP) === MAX_RECORD_STAMPS,
  "A first upload of 1,105 changed words stamps 450 of them");
assert(Object.keys(first.writes).length === 1105 && count(first.writes, REMOVE) === 0,
  "Every word is sent, and an empty server has nothing to remove");
assert(Object.entries(first.writes).filter(([, fields]) => !("serverSyncedAt" in fields)).length === 655,
  "The words over the limit are sent without a stamp");

const six = words(600);
let server: Records = {};
const stamps: number[] = [];
for (let sync = 1; sync <= 3; sync++) {
  const plan = planLearningWrite(six, server, sentinels);
  stamps.push(count(plan.writes, STAMP));
  server = apply(server, plan.writes, sync);
}
assert(stamps.join(",") === "450,150,0", "600 words are stamped over syncs: 450, then 150, then none");
assert(Object.keys(planLearningWrite(six, server, sentinels).writes).length === 0,
  "A sync that changes nothing sends no word");
assert(Object.values(server).filter(record => record.serverSyncedAt === 1).length === 450,
  "An unchanged word keeps the stamp it got first");

const answered = { ...six, w0007: word(2) };
const one = planLearningWrite(answered, server, sentinels);
assert(Object.keys(one.writes).join() === "w0007" && one.writes.w0007.serverSyncedAt === STAMP,
  "Answering one word sends and stamps only that word");

const wrongToday = { ...word(3), lastCorrectDate: undefined };
const { lastCorrectDate: _dropped, ...noDate } = wrongToday;
for (const [label, winner] of [["unset", wrongToday], ["absent", noDate]] as const) {
  const plan = planLearningWrite({ w0000: winner }, { w0000: { ...word(1), serverSyncedAt: 1 } }, sentinels);
  assert(plan.writes.w0000.lastCorrectDate === REMOVE, `A field the winner leaves ${label} is removed from the server`);
}

const future = { w0000: { ...word(1), serverSyncedAt: 1, futureField: 7 } as LearningItemProgress };
assert(Object.keys(planLearningWrite({ w0000: word(1) }, future, sentinels).writes).length === 0,
  "A field a newer app added is not a change");
assert(!("futureField" in planLearningWrite({ w0000: word(2) }, future, sentinels).writes.w0000),
  "A field a newer app added is never removed");

const stampedTwice = { a: { ...word(1), serverSyncedAt: 1 }, b: { ...word(1), serverSyncedAt: 1 } };
const over = planLearningWrite({ a: word(2), b: word(2) }, stampedTwice, sentinels, 1);
assert(over.writes.a.serverSyncedAt === STAMP && over.writes.b.serverSyncedAt === REMOVE,
  "A changed word over the limit loses the stamp of its old content");
const overFresh = planLearningWrite({ a: word(2), b: word(2) }, { a: word(1), b: word(1) }, sentinels, 1);
assert(!("serverSyncedAt" in overFresh.writes.b), "A word with no stamp to lose gets no removal");

const first2 = planLearningWrite({ a: word(1), b: word(2) }, { a: word(1), b: word(1) }, sentinels, 1);
assert(first2.writes.b.serverSyncedAt === STAMP && !("a" in first2.writes),
  "A changed word is stamped before an unchanged one without a stamp");
