import { UserData } from "../../src/domain/models/user";
import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { assert } from "../support/assertions";
import { allQuestions } from "../support/bundledCatalogue";
import { fixture } from "./applicationTests";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let turn = 0; turn < 10; turn++) await new Promise<void>(resolve => { setImmediate(resolve); }); };
const withXp = (xp: number): UserData => ({ ...clone(DEFAULT_USER_DATA), xp });

interface HeldRead { release(): void; fail(error: unknown): void }

/** A managed guest whose disk reads wait for the test, each returning the disk as it was when it began. */
async function managedGuest(start: UserData = withXp(0)) {
  const world = fixture();
  const disk = new Map<string, UserData>([["guest", clone(start)]]);
  const reads: HeldRead[] = [];
  let heldSave: Promise<void> | null = null;
  world.deps.local.saveProfile = async (owner, data) => {
    if (heldSave) await heldSave;
    if (world.state.failSave) throw new Error("disk");
    disk.set(owner, clone(data));
  };
  world.deps.local.loadProfile = owner => {
    const seen = clone(disk.get(owner) ?? null);
    return new Promise<UserData | null>((resolve, reject) => {
      reads.push({ release: () => resolve(seen), fail: reject });
    });
  };
  await world.app.progress.beginProfileTransition();
  world.app.progress.activateProfile("guest", clone(start));
  const holdSaves = () => {
    let release = () => undefined as void;
    heldSave = new Promise<void>(resolve => { release = () => { heldSave = null; resolve(); }; });
    return release;
  };
  return { ...world, disk, reads, holdSaves, actions: () => world.app.progress.getSnapshot() };
}

function answer(actions: () => ReturnType<ReturnType<typeof fixture>["app"]["progress"]["getSnapshot"]>) {
  const question = allQuestions[0];
  actions().recordAnswer({
    question, picked: question.meaning, xpReward: question.xp || 10, sessionMode: "PRACTICE",
    quality: { responseTimeMs: 2400, attemptNumber: 1 },
  });
}

async function runAnswerDuringReadTests() {
  const { disk, reads, actions } = await managedGuest();
  const refresh = actions().refresh();
  await settle();
  answer(actions);
  const gained = actions().userData.xp;
  await settle();
  reads[0].release();
  await refresh;
  assert(gained > 0 && actions().userData.xp === gained && disk.get("guest")?.xp === gained,
    "XP earned while a refresh reads the disk stays in memory and on disk");
  actions().setSoundEnabled(false);
  await settle();
  assert(disk.get("guest")?.xp === gained && disk.get("guest")?.soundEnabled === false,
    "A later settings change is saved and does not write the refresh's stale read back");
}

async function runQuietRefreshTests() {
  const { disk, reads, actions } = await managedGuest();
  disk.set("guest", withXp(30));
  const refresh = actions().refresh();
  await settle();
  reads[0].release();
  await refresh;
  assert(actions().userData.xp === 30, "With nothing changed meanwhile, a refresh applies what it read");
}

async function runResetDuringReadTests() {
  const { app, disk, reads, actions } = await managedGuest(withXp(50));
  const refresh = actions().refresh();
  await settle();
  const reset = await app.progress.clearManagedProfile();
  reads[0].release();
  await refresh;
  assert(reset.success && actions().userData.xp === 0 && disk.get("guest")?.xp === 0,
    "A reset that finishes while a refresh reads is not undone by it");
}

async function runOverlappingRefreshTests(laterFinishesFirst: boolean) {
  const { disk, reads, actions } = await managedGuest();
  const first = actions().refresh();
  await settle();
  disk.set("guest", withXp(20));
  const second = actions().refresh();
  await settle();
  const order = laterFinishesFirst ? [reads[1], reads[0]] : [reads[0], reads[1]];
  order.forEach(read => read.release());
  await Promise.all([first, second]);
  actions().setSoundEnabled(false);
  await settle();
  assert(actions().userData.xp === 20 && disk.get("guest")?.xp === 20 && disk.get("guest")?.soundEnabled === false,
    `The refresh started last wins (${laterFinishesFirst ? "it finishes first" : "it finishes last"})`);
}

async function runProfileChangeDuringReadTests() {
  const { app, state, reads, actions } = await managedGuest(withXp(3));
  const refresh = actions().refresh();
  await settle();
  state.signedIn = true;
  await app.progress.beginProfileTransition();
  app.progress.activateProfile("account:learner", withXp(7));
  reads[0].release();
  await refresh;
  assert(app.progress.getManagedProfile() === "account:learner" && actions().userData.xp === 7,
    "A read of the previous profile is not applied after a switch");
}

async function runWriteWhileDrainingTests() {
  const { disk, reads, holdSaves, actions } = await managedGuest();
  const release = holdSaves();
  actions().setSoundEnabled(false);
  const refresh = actions().refresh();
  actions().setReduceMotion(true);
  release();
  await settle();
  const readsStarted = reads.length;
  // Released either way, so a regression fails here instead of leaving the refresh pending.
  reads.forEach(read => read.release());
  await refresh;
  await settle();
  const saved = disk.get("guest");
  assert(readsStarted === 0 && saved?.soundEnabled === false && saved.reduceMotion === true,
    "A write accepted while a refresh waits for the queue drops that refresh before it reads");
}

async function runUnsavedProgressTests() {
  const { state, reads, actions } = await managedGuest();
  state.failSave = true;
  answer(actions);
  const gained = actions().userData.xp;
  await settle();
  const refused = actions().refresh().then(() => false, () => true);
  await settle();
  const readsStarted = reads.length;
  reads.forEach(read => read.release());
  assert(await refused && readsStarted === 0 && actions().userData.xp === gained,
    "A refresh is refused while progress is unsaved, so it cannot load the older disk over it");
}

async function runReadFailureTests() {
  const stale = await managedGuest();
  const dropped = stale.actions().refresh();
  await settle();
  stale.actions().setSoundEnabled(false);
  stale.reads[0].fail(new Error("disk"));
  let droppedFailed = false;
  try { await dropped; } catch { droppedFailed = true; }
  assert(!droppedFailed, "A failed read of a refresh that memory has outrun is dropped quietly");
  const current = await managedGuest();
  const kept = current.actions().refresh();
  await settle();
  current.reads[0].fail(new Error("disk"));
  let keptFailed = false;
  try { await kept; } catch { keptFailed = true; }
  assert(keptFailed, "A failed read of a current refresh is reported");
}

export async function runRefreshRaceTests() {
  await runAnswerDuringReadTests();
  await runQuietRefreshTests();
  await runResetDuringReadTests();
  await runOverlappingRefreshTests(false);
  await runOverlappingRefreshTests(true);
  await runProfileChangeDuringReadTests();
  await runWriteWhileDrainingTests();
  await runUnsavedProgressTests();
  await runReadFailureTests();
}
