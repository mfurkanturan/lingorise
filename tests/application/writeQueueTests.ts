import { profileBackupKey } from "../../src/application/profileBackup";
import { createProfileStorage } from "../../src/application/profileStorage";
import { UserData } from "../../src/domain/models/user";
import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { assert } from "../support/assertions";
import { fixture } from "./applicationTests";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let turn = 0; turn < 10; turn++) await new Promise<void>(resolve => { setImmediate(resolve); }); };

/** A guest profile whose disk the test breaks and repairs. */
async function brokenDisk() {
  const world = fixture();
  const disk = { broken: true, stored: null as UserData | null, attempts: 0 };
  world.deps.local.saveProfile = async (_owner, data) => {
    disk.attempts++;
    if (disk.broken) throw new Error("disk");
    disk.stored = clone(data);
  };
  world.deps.local.loadProfile = async () => (disk.stored ? clone(disk.stored) : null);
  await world.app.progress.beginProfileTransition();
  world.app.progress.activateProfile("guest", clone(DEFAULT_USER_DATA));
  return { ...world, disk, actions: () => world.app.progress.getSnapshot() };
}

const lastFailureStreak = (events: Array<{ name: string; params: unknown }>) =>
  (events.filter(event => event.name === "local_save_failed").at(-1)?.params as { consecutiveFailures: number }).consecutiveFailures;

async function runRecoveryTests() {
  const { disk, actions } = await brokenDisk();
  actions().setSoundEnabled(false);
  await settle();
  actions().setReduceMotion(true);
  await settle();
  assert(actions().saveFailureNotice === "saveQueueFailed", "A second failure keeps the one notice of its streak");
  disk.broken = false;
  actions().setSoundEnabled(true);
  await settle();
  assert(disk.attempts === 3 && disk.stored?.soundEnabled === true && disk.stored.reduceMotion === true,
    "After failed writes the next one is tried and saves their changes");
  let refreshFailed = false;
  try { await actions().refresh(); } catch { refreshFailed = true; }
  assert(!refreshFailed && actions().saveFailureNotice === null, "Once a write succeeds the error and the notice are gone");
}

async function runNoticeTests() {
  const { disk, actions, state } = await brokenDisk();
  let notices = 0;
  const observe = () => { if (actions().saveFailureNotice) { notices++; actions().clearSaveFailureNotice(); } };
  const change = async (sound: boolean) => { actions().setSoundEnabled(sound); await settle(); observe(); };
  await change(false);
  await change(true);
  await change(false);
  assert(notices === 1 && lastFailureStreak(state.events) === 3, "A failure streak shows one notice and tracks every failure");
  disk.broken = false;
  await change(true);
  assert(notices === 1, "A write that succeeds after a failure streak raises no notice");
  disk.broken = true;
  await change(false);
  assert(notices === 2 && lastFailureStreak(state.events) === 1, "The next failure starts a new streak with a notice of its own");
}

async function runTransitionTests() {
  const { app, disk, actions, state } = await brokenDisk();
  actions().setSoundEnabled(false);
  await settle();
  disk.broken = false;
  await app.progress.beginProfileTransition();
  assert(disk.stored?.soundEnabled === false && actions().saveFailureNotice === null, "A transition saves the newest profile after a failure");
  app.progress.activateProfile("guest", clone(disk.stored!));
  disk.broken = true;
  actions().setSoundEnabled(true);
  await settle();
  assert(lastFailureStreak(state.events) === 1 && actions().saveFailureNotice === "saveQueueFailed",
    "A transition that saved the profile ends the failure streak");
  let blocked = false;
  try { await app.progress.beginProfileTransition(); } catch { blocked = true; }
  assert(blocked && lastFailureStreak(state.events) === 2, "A transition whose retry fails still blocks and is tracked");
}

async function runOverlappingTransitionTests() {
  const { app, disk, actions } = await brokenDisk();
  actions().setSoundEnabled(false);
  await settle();
  disk.broken = false;
  const outcomes = await Promise.allSettled([app.progress.beginProfileTransition(), app.progress.beginProfileTransition()]);
  assert(disk.attempts === 2 && outcomes.every(outcome => outcome.status === "fulfilled"),
    "Overlapping transitions save the failed profile once and both go through");
}

async function runOrderTests() {
  const world = fixture();
  let failFirst: (error: Error) => void = () => undefined;
  let stored: UserData | null = null;
  let calls = 0;
  world.deps.local.saveProfile = async (_owner, data) => {
    if (++calls === 1) return new Promise<void>((_, reject) => { failFirst = reject; });
    stored = clone(data);
  };
  await world.app.progress.beginProfileTransition();
  world.app.progress.activateProfile("guest", clone(DEFAULT_USER_DATA));
  world.app.progress.getSnapshot().setSoundEnabled(false);
  world.app.progress.getSnapshot().setReduceMotion(true);
  await settle();
  assert(calls === 1, "A queued write waits for the one before it");
  failFirst(new Error("disk"));
  await settle();
  const saved = stored as UserData | null;
  assert(saved?.soundEnabled === false && saved.reduceMotion === true, "A write queued behind a failing one still runs and saves");
}

async function runReasonlessFailureTests() {
  for (const reason of [undefined, null, 0]) {
    const world = fixture();
    let attempts = 0;
    world.deps.local.saveProfile = async () => { if (++attempts === 1) await Promise.reject(reason); };
    await world.app.progress.beginProfileTransition();
    world.app.progress.activateProfile("guest", clone(DEFAULT_USER_DATA));
    world.app.progress.getSnapshot().setSoundEnabled(false);
    await settle();
    await world.app.progress.beginProfileTransition();
    assert(attempts === 2, `A write rejected with ${String(reason)} still counts as failed and is retried`);
  }
}

async function runAccountTests() {
  const { app, deps, state } = fixture();
  let broken = true;
  deps.local.saveProfile = async () => { if (broken) throw new Error("disk"); };
  state.signedIn = true;
  await app.progress.beginProfileTransition();
  app.progress.activateProfile("account:learner", clone(DEFAULT_USER_DATA));
  app.progress.getSnapshot().setSoundEnabled(false);
  await settle();
  assert(!state.calls.includes("remote.profile"), "A profile that was not saved locally is not uploaded");
  broken = false;
  app.progress.getSnapshot().setReduceMotion(true);
  await settle();
  assert(state.calls.includes("remote.profile"), "The write that recovers an account's profile uploads it");
}

async function runBackupTests() {
  const map = new Map([["@lingterra_profile_v1:guest", JSON.stringify({ ...DEFAULT_USER_DATA, xp: 40 })]]);
  let backupBroken = true;
  const kv = {
    async getItem(key: string) { return map.get(key) ?? null; },
    async setItem(key: string, value: string) {
      if (backupBroken && key === profileBackupKey("guest")) throw new Error("disk");
      map.set(key, value);
    },
    async removeItem(key: string) { map.delete(key); },
  };
  const storage = createProfileStorage(kv, () => Date.parse("2026-12-27T12:00:00Z"));
  const { app, deps } = fixture();
  deps.local.saveProfile = storage.saveProfile;
  await app.progress.beginProfileTransition();
  app.progress.activateProfile("guest", { ...clone(DEFAULT_USER_DATA), xp: 40 });
  app.progress.getSnapshot().setSoundEnabled(false);
  await settle();
  assert(JSON.parse(map.get("@lingterra_profile_v1:guest")!).soundEnabled !== false, "A write whose backup fails leaves the record");
  backupBroken = false;
  app.progress.getSnapshot().setReduceMotion(true);
  await settle();
  const backup = JSON.parse(map.get(profileBackupKey("guest")) ?? "null") as { raw: string } | null;
  const saved = JSON.parse(map.get("@lingterra_profile_v1:guest")!);
  assert(backup !== null && JSON.parse(backup.raw).xp === 40 && saved.soundEnabled === false && saved.reduceMotion === true,
    "Once the backup can be written the next write makes it and saves the profile");
}

export async function runWriteQueueTests() {
  await runRecoveryTests();
  await runNoticeTests();
  await runTransitionTests();
  await runOverlappingTransitionTests();
  await runOrderTests();
  await runReasonlessFailureTests();
  await runAccountTests();
  await runBackupTests();
}
