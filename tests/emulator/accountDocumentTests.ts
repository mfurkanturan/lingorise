import { RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, Firestore, getDoc, setDoc } from "firebase/firestore";
import { LearningItemProgress, UserData } from "../../src/domain/models/user";
import { DEFAULT_USER_DATA } from "../../src/domain/user/userDefaults";
import { writeAccountDocument } from "../../src/infrastructure/accountDocument";

type Stored = Record<string, Record<string, unknown> & { serverSyncedAt?: { toMillis(): number } }>;

function check(condition: boolean, name: string) {
  if (!condition) throw new Error(`Account document: ${name}`);
}

const word = (attempts: number): LearningItemProgress => ({
  status: "learning", attempts, correctCount: attempts, wrongCount: 0, repetitions: attempts,
  distinctCorrectDays: 1, lastCorrectDate: "2026-08-24", intervalDays: 1, easeFactor: 2.5,
  nextReviewAt: 1000, lastAnsweredAt: 500,
});
const profile = (attempts: number): UserData => ({
  ...DEFAULT_USER_DATA,
  learningProgress: Object.fromEntries(
    Array.from({ length: 1105 }, (_, i) => [`w${String(i).padStart(4, "0")}`, word(attempts)])),
});

/** The account write, run through the real SDK against the emulator, with the app's own settings. */
export async function runAccountDocumentTests(env: RulesTestEnvironment) {
  const db = env.authenticatedContext("dora").firestore({ ignoreUndefinedProperties: true }) as unknown as Firestore;
  const ref = doc(db, "users/dora");
  const records = async () => ((await getDoc(ref)).data()?.learningProgress ?? {}) as Stored;
  const stamps = (stored: Stored) => Object.fromEntries(Object.entries(stored)
    .filter(([, record]) => record.serverSyncedAt).map(([id, record]) => [id, record.serverSyncedAt!.toMillis()]));
  const kept = (before: Record<string, number>, after: Record<string, number>) =>
    Object.entries(before).every(([id, time]) => after[id] === time);

  const counts: number[] = [];
  let before: Record<string, number> = {};
  for (let sync = 1; sync <= 4; sync++) {
    await writeAccountDocument(db, "dora", profile(1));
    const stored = await records();
    const after = stamps(stored);
    check(Object.keys(stored).length === 1105, `sync ${sync} holds every word`);
    check(kept(before, after), `sync ${sync} keeps the stamps of unchanged words`);
    counts.push(Object.keys(after).length);
    before = after;
  }
  check(counts.join(",") === "450,900,1105,1105", `1,105 words are stamped over syncs (${counts.join(",")})`);

  await setDoc(ref, { learningProgress: { w0000: { futureField: 7 } } }, { merge: true });
  const answered = profile(1);
  answered.learningProgress.w0000 = { ...word(3), wrongCount: 2, lastCorrectDate: undefined };
  await writeAccountDocument(db, "dora", answered);
  const fixed = (await records()).w0000;
  check(fixed.attempts === 3 && !("lastCorrectDate" in fixed), "the winner's unset field is removed");
  check(fixed.futureField === 7 && fixed.serverSyncedAt !== undefined, "a newer app's field is kept");

  const all = profile(5);
  await writeAccountDocument(db, "dora", all);
  const latest = await records();
  check(Object.keys(latest).length === 1105 && Object.values(latest).every(record => record.attempts === 5),
    "a sync of 1,105 changed words commits every word");
  check(Object.keys(stamps(latest)).length === 450, "changed words over the limit lose their old stamps");
  console.log("Account document (emulator): PASS");
}
