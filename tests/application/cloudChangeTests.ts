import { buildActiveSession } from "../../src/application/sessionRestoration";
import { ActiveSessionState, UserData } from "../../src/domain/models/user";
import { changesSyncedFields } from "../../src/domain/sync/progressMerge";
import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { assert } from "../support/assertions";
import { allQuestions, CONTENT_VERSION } from "../support/bundledCatalogue";
import { fixture } from "./applicationTests";

type SessionChange = Partial<Parameters<typeof buildActiveSession>[0]>;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const turn = () => new Promise<void>(resolve => { setImmediate(resolve); });
const settle = async () => { for (let count = 0; count < 10; count++) await turn(); };
const quality = { responseTimeMs: 2400, attemptNumber: 1 };
const questions = allQuestions.filter(q => q.level === "A1" && q.definitionEn).slice(0, 3);
const [question] = questions;

/** A signed-in account with a practice open; its local saves can be held or failed, its uploads are kept. */
async function account() {
  const world = fixture();
  const saves: UserData[] = [];
  const uploads: UserData[] = [];
  const held: (() => void)[] = [];
  const disk = { hold: false, failNext: false };
  world.deps.local.saveProfile = async (_owner, data) => {
    if (disk.hold) await new Promise<void>(resolve => { held.push(resolve); });
    if (disk.failNext) { disk.failNext = false; throw new Error("disk"); }
    saves.push(clone(data));
  };
  world.deps.remote.saveProfile = async (_uid, data) => { uploads.push(clone(data)); };
  world.state.signedIn = true;
  await world.app.progress.beginProfileTransition();
  world.app.progress.activateProfile("account:learner", clone(DEFAULT_USER_DATA));
  const actions = () => world.app.progress.getSnapshot();
  const open = (change: SessionChange = {}) => buildActiveSession({
    sessionId: "session-1", catalogVersion: CONTENT_VERSION, questions, currentIndex: 0, answers: [],
    sessionMode: "PRACTICE", startedAt: 1, pickedAnswer: null, submitted: false, ...change,
  });
  const answered = () => open({ pickedAnswer: question.meaning, submitted: true,
    answers: [{ questionId: question.id, isCorrect: true, xpEarned: 10 }] });
  const answer = () => actions().recordAnswer({
    question, picked: question.meaning, xpReward: 10, sessionMode: "PRACTICE", quality, session: answered(),
  });
  actions().setActiveSession(open());
  await settle();
  const release = async () => { disk.hold = false; held.splice(0).forEach(resume => resume()); await settle(); };
  /** Local saves and uploads made by `step`. */
  const count = async (step: () => unknown) => {
    const [before, sent] = [saves.length, uploads.length];
    step();
    await settle();
    return { saved: saves.length - before, uploaded: uploads.length - sent };
  };
  const holding = () => held.length;
  /** Picks `pickedAnswer` on the stored session's current question. */
  const pick = (pickedAnswer: string) =>
    actions().setActiveSession(open({ ...actions().userData.activeSession, pickedAnswer }));
  return { app: world.app, actions, open, answered, answer, pick, disk, release, count, uploads, holding };
}

async function runDeviceOnlyTests() {
  const { actions, open, count } = await account();
  const pick = await count(() => actions().setActiveSession(open({ pickedAnswer: question.meaning })));
  const next = await count(() => actions().setActiveSession(open({ currentIndex: 1 })));
  assert(pick.saved === 1 && pick.uploaded === 0 && next.saved === 1 && next.uploaded === 0,
    "A pick or moving to the next question is saved on the device and not uploaded");
  const setting = await count(() => actions().setSoundEnabled(false));
  assert(setting.saved === 1 && setting.uploaded === 1, "A setting change is uploaded");
  const english = await count(() => actions().setMeaningLanguage("en"));
  const mirrored = await count(() => actions().setActiveSession(open({ pickedAnswer: question.definitionEn })));
  assert(english.uploaded === 1 && mirrored.saved === 1 && mirrored.uploaded === 0,
    "After a language change the translated session is saved on the device only");
}

/** Holds `first` on the disk, queues `second` behind it, then lets both through. */
async function behind(run: Awaited<ReturnType<typeof account>>, first: () => void, second: () => void) {
  run.disk.hold = true;
  first();
  await settle();
  const held = run.holding() === 1;
  second();
  await run.release();
  return held;
}

async function runInFlightTests() {
  const twoChanges = await account();
  const firstHeld = await behind(twoChanges, () => twoChanges.actions().setAvatarId("fox"), twoChanges.answer);
  const last = twoChanges.uploads.at(-1);
  assert(firstHeld && last?.avatarId === "fox" && last.xp === twoChanges.actions().userData.xp && last.xp > 0,
    "Two uploads waiting on the disk: the last one carries the second change's XP");
  const pickFirst = await account();
  const pickHeld = await behind(pickFirst,
    () => pickFirst.actions().setActiveSession(pickFirst.open({ pickedAnswer: question.meaning })), pickFirst.answer);
  const xp = pickFirst.actions().userData.xp;
  assert(pickHeld && pickFirst.uploads.at(-1)?.xp === xp && xp > 0,
    "An answer queued behind a pick is uploaded with its XP");
}

async function runFailedSaveTests() {
  const { actions, open, answer, pick, disk, count, uploads } = await account();
  disk.failNext = true;
  const failed = await count(answer);
  assert(failed.saved === 0 && failed.uploaded === 0,
    "An answer whose local save failed does not reach the cloud before the device");
  const picked = await count(() => pick("x"));
  assert(picked.saved === 1 && picked.uploaded === 1 && uploads.at(-1)?.xp === actions().userData.xp,
    "The next saved write, even a pick, uploads the answer");
  const later = await count(() => actions().setActiveSession(open({ currentIndex: 1 })));
  assert(later.uploaded === 0, "Once uploaded, the failed answer is not uploaded again");
  const twice = await account();
  twice.disk.failNext = true;
  await twice.count(twice.answer);
  twice.disk.failNext = true;
  await twice.count(() => twice.pick("x"));
  const caught = await twice.count(() => twice.pick("y"));
  assert(caught.uploaded === 1 && twice.uploads.at(-1)?.xp === twice.actions().userData.xp,
    "A failed pick after a failed answer does not drop the answer's upload");
  const quiet = await account();
  quiet.disk.failNext = true;
  await quiet.count(() => quiet.actions().setActiveSession(quiet.open({ pickedAnswer: "x" })));
  const after = await quiet.count(() => quiet.actions().setActiveSession(quiet.open({ pickedAnswer: "y" })));
  assert(after.saved === 1 && after.uploaded === 0, "A failed pick leaves nothing for the cloud to catch up on");
}

/** A transition saves the failed write again before it goes on; what follows starts with nothing behind. */
async function runRecoveredTests() {
  for (const recovery of ["reopen", "reset"] as const) {
    const run = await account();
    run.disk.failNext = true;
    await run.count(() => run.actions().setSoundEnabled(false));
    if (recovery === "reopen") {
      await run.app.progress.beginProfileTransition();
      run.app.progress.activateProfile("account:learner", run.actions().userData);
    } else {
      await run.app.progress.clearManagedProfile();
    }
    const pick = await run.count(() => run.actions().setActiveSession(run.open({ pickedAnswer: "x" })));
    assert(pick.saved === 1 && pick.uploaded === 0,
      `After a ${recovery} that saved the failed write, a pick is not uploaded`);
  }
}

async function runEqualityTests() {
  const { actions, open, answered, answer, count } = await account();
  const stored = actions().userData.activeSession!;
  const reordered = Object.fromEntries(Object.entries(stored).reverse()) as ActiveSessionState;
  const same = await count(() => actions().setActiveSession({ ...reordered, writingOffer: undefined }));
  assert(same.saved === 0, "The same session in another key order, or with an unset field, is not saved again");
  const reversed = [...stored.questionIds].reverse();
  const order = await count(() => actions().setActiveSession({ ...stored, questionIds: reversed }));
  assert(order.saved === 1, "A session whose question order changed is saved");
  actions().setActiveSession(open());
  await settle();
  answer();
  await settle();
  const mirror = await count(() => actions().setActiveSession(answered()));
  assert(mirror.saved === 0, "After an answer, the session the practice screen mirrors is not saved a second time");
  actions().setActiveSession(null);
  await settle();
  const none = await count(() => actions().setActiveSession(null));
  assert(none.saved === 0, "Clearing a session that is already cleared saves nothing");
}

function runSyncedFieldTests() {
  const base = clone(DEFAULT_USER_DATA);
  const word = { word: "run", meaning: "koşmak", level: "A1" as const };
  assert(!changesSyncedFields(base, { ...base, lastCompletedWord: word, counterSource: "device-2" }),
    "Changing only on-device fields changes nothing the cloud holds");
  const { xp: _xp, ...withoutXp } = base;
  assert(changesSyncedFields(withoutXp as UserData, base) && changesSyncedFields(base, withoutXp as UserData),
    "A field that appears or disappears counts as a cloud change");
}

export async function runCloudChangeTests() {
  runSyncedFieldTests();
  await runDeviceOnlyTests();
  await runInFlightTests();
  await runFailedSaveTests();
  await runRecoveredTests();
  await runEqualityTests();
}
