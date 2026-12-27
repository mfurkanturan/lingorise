import { profileBackupKey } from "../../src/application/profileBackup";
import { createProfileCoordinator } from "../../src/application/profileCoordinator";
import { RemoteProgressRepository } from "../../src/application/ports";
import { createProfileStorage } from "../../src/application/profileStorage";
import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { assert } from "../support/assertions";
import { fixture } from "./applicationTests";

const PROFILE = "@lingterra_profile_v1:guest";
const BACKUP = profileBackupKey("guest");
const now = () => Date.parse("2026-12-27T12:00:00Z");
const pause = () => new Promise<void>(resolve => { setImmediate(resolve); });

/** An AsyncStorage stand-in whose calls take a turn, so concurrent operations interleave. */
function memoryStore(initial: Array<[string, string]> = []) {
  const map = new Map(initial);
  const failing = new Set<string>();
  const sets: string[] = [];
  const kv = {
    async getItem(key: string) { await pause(); return map.get(key) ?? null; },
    async setItem(key: string, value: string) {
      await pause();
      if (failing.has(key)) throw new Error("disk");
      sets.push(key);
      map.set(key, value);
    },
    async removeItem(key: string) { await pause(); if (failing.has(key)) throw new Error("disk"); map.delete(key); },
  };
  const backupRaw = () => { const text = map.get(BACKUP); return text === undefined ? null : JSON.parse(text).raw; };
  return { map, failing, sets, kv, backupRaw };
}

const record = (xp: number) => JSON.stringify({ ...DEFAULT_USER_DATA, xp });
const legacyShape = JSON.stringify({ xp: 7, solvedQuestionIds: ["old"], reviewQueue: [{ id: "old" }] });

async function runCopyTests() {
  const store = memoryStore([[PROFILE, legacyShape]]);
  const storage = createProfileStorage(store.kv, now);
  await storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 8 });
  assert(store.backupRaw() === legacyShape, "The stored record is copied verbatim, unnormalised, before the first write");
  await storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 9 });
  await createProfileStorage(store.kv, now).saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 10 });
  assert(store.backupRaw() === legacyShape, "Later writes and restarts in the same generation keep the backup");
  await createProfileStorage(store.kv, now, { backupGeneration: 2 }).saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 11 });
  assert(store.backupRaw() === record(10), "A new generation copies the record as it was before that build wrote it");
  for (const damaged of ["{not json", "{}", "{\"xp\":\"broken\"}", "[1]"]) {
    store.map.set(PROFILE, damaged);
    await createProfileStorage(store.kv, now, { backupGeneration: 3 }).saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 12 });
    assert(store.backupRaw() === record(10) && store.map.get(PROFILE) === record(12),
      `A damaged record (${damaged}) never replaces a sound backup and does not block the write`);
  }
  store.map.set(BACKUP, JSON.stringify({ generation: 1, savedAt: now(), raw: "{}" }));
  store.map.set(PROFILE, record(13));
  await createProfileStorage(store.kv, now).saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 14 });
  assert(store.backupRaw() === record(13), "A backup holding no usable profile counts as missing, even in this generation");
  const fresh = memoryStore();
  await createProfileStorage(fresh.kv, now).saveProfile("guest", DEFAULT_USER_DATA);
  assert(!fresh.map.has(BACKUP), "A profile with nothing stored yet gets no backup");
}

/** About the largest profile there is: all 1,105 words practised, a year of history, 300 favourites. */
function everyWordPractised() {
  const ids = Array.from({ length: 1105 }, (_, index) => `b1-everyday-life-${String(index).padStart(4, "0")}`);
  const learningProgress = Object.fromEntries(ids.map(id => [id, {
    status: "learning", attempts: 12, correctCount: 9, wrongCount: 3, consecutiveWrongCount: 0, repetitions: 4,
    distinctCorrectDays: 4, lastCorrectDate: "2026-12-20", intervalDays: 21, easeFactor: 2.36,
    nextReviewAt: now(), lastAnsweredAt: now(), serverSyncedAt: now(),
  }]));
  const practiceHistory = Array.from({ length: 365 }, (_, day) => ({
    date: new Date(now() - day * 86_400_000).toISOString().slice(0, 10),
    answered: 40, correct: 31, xp: 120, sources: { practice: 30, review: 10 },
  }));
  return {
    ...DEFAULT_USER_DATA, xp: 99999, learningProgress, practiceHistory,
    solvedQuestionIds: ids, rewardedQuestionIds: ids, favoriteWordIds: ids.slice(0, 300),
  };
}

async function runRestoreTests() {
  const store = memoryStore([[PROFILE, legacyShape]]);
  const storage = createProfileStorage(store.kv, now);
  await storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 1 });
  await storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 0, solvedQuestionIds: [] });
  assert(await storage.restoreProfileBackup("guest") && (await storage.loadProfile("guest"))?.xp === 7,
    "Restoring brings back the profile as it was before the first write");
  const invalid = [null, "{not json", JSON.stringify({ generation: "1", savedAt: now(), raw: legacyShape }),
    JSON.stringify({ generation: 1, savedAt: now(), raw: "{not json" }), JSON.stringify({ generation: 1, savedAt: now(), raw: "{}" })];
  for (const backup of invalid) {
    if (backup === null) store.map.delete(BACKUP); else store.map.set(BACKUP, backup);
    store.map.set(PROFILE, record(5));
    assert(!await storage.restoreProfileBackup("guest") && store.map.get(PROFILE) === record(5),
      "An absent or unusable backup restores nothing and leaves the profile as it is");
  }
  const older = memoryStore([[PROFILE, "{}"], [BACKUP, JSON.stringify({ generation: 1, savedAt: now(), raw: legacyShape })]]);
  const newer = createProfileStorage(older.kv, now, { backupGeneration: 2 });
  await newer.saveProfile("guest", DEFAULT_USER_DATA);
  await newer.restoreProfileBackup("guest");
  await newer.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 8 });
  assert(JSON.parse(older.map.get(BACKUP)!).generation === 2 && older.backupRaw() === legacyShape,
    "A record restored in this process is backed up for this generation before the next write");
  const large = memoryStore();
  const bigRaw = JSON.stringify(everyWordPractised());
  large.map.set(PROFILE, bigRaw);
  const largeStorage = createProfileStorage(large.kv, now);
  await largeStorage.saveProfile("guest", DEFAULT_USER_DATA);
  assert(await largeStorage.restoreProfileBackup("guest") && large.map.get(PROFILE) === bigRaw && bigRaw.length > 400_000,
    "A profile with every word practised is backed up and restored whole");
}

async function runOrderingTests() {
  const store = memoryStore([[PROFILE, legacyShape]]);
  const storage = createProfileStorage(store.kv, now);
  await Promise.all([1, 2].map(xp => storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp })));
  assert(store.backupRaw() === legacyShape && store.sets.filter(key => key === BACKUP).length === 1,
    "Two concurrent first writes make one backup, of the original record");
  const racing = memoryStore([[PROFILE, legacyShape]]);
  const racingStorage = createProfileStorage(racing.kv, now);
  await Promise.all([racingStorage.saveProfile("guest", DEFAULT_USER_DATA), racingStorage.removeProfile("guest")]);
  assert(!racing.map.has(BACKUP) && !racing.map.has(PROFILE), "Removing during a first write leaves neither profile nor backup");
  const restoring = memoryStore([[PROFILE, legacyShape]]);
  const restoringStorage = createProfileStorage(restoring.kv, now);
  const [, restored] = await Promise.all([
    restoringStorage.saveProfile("guest", DEFAULT_USER_DATA), restoringStorage.restoreProfileBackup("guest"),
  ]);
  assert(restored && restoring.map.get(PROFILE) === legacyShape, "Restoring waits for a running first write and reads its copy");
}

async function runFailureTests() {
  const store = memoryStore([[PROFILE, legacyShape]]);
  const storage = createProfileStorage(store.kv, now);
  store.failing.add(BACKUP);
  let failed = false;
  try { await storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 1 }); } catch { failed = true; }
  assert(failed && store.map.get(PROFILE) === legacyShape, "A backup that cannot be written stops the write and keeps the record");
  store.failing.delete(BACKUP);
  await storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 2 });
  assert(store.backupRaw() === legacyShape, "The next write backs up the record the failed one kept");
  store.failing.add(BACKUP);
  failed = false;
  try { await storage.resetProfile("guest", DEFAULT_USER_DATA); } catch { failed = true; }
  assert(failed && store.map.get(PROFILE) === record(2), "A reset whose backup cannot be dropped leaves the profile unchanged");
  store.failing.delete(BACKUP);
  store.failing.add(PROFILE);
  failed = false;
  try { await storage.resetProfile("guest", DEFAULT_USER_DATA); } catch { failed = true; }
  assert(failed && store.map.get(PROFILE) === record(2) && !store.map.has(BACKUP), "A failed reset write keeps the old profile");
  store.failing.delete(PROFILE);
  await storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 3 });
  assert(store.backupRaw() === record(2), "After a failed reset the kept profile is backed up again by the next write");
}

async function runDeletionTests() {
  const store = memoryStore([[PROFILE, record(4)], ["@lingterra_profile_v1:account%3Aa", record(6)]]);
  const storage = createProfileStorage(store.kv, now);
  await storage.saveProfile("guest", DEFAULT_USER_DATA);
  await storage.saveProfile("account:a", DEFAULT_USER_DATA);
  await storage.removeProfile("account:a");
  assert(!store.map.has(profileBackupKey("account:a")) && !store.map.has("@lingterra_profile_v1:account%3Aa"),
    "Deleting an account's profile deletes its backup too");
  assert(store.backupRaw() === record(4), "Deleting an account leaves the guest's backup alone");
  store.sets.length = 0;
  await storage.resetProfile("guest", DEFAULT_USER_DATA);
  assert(!store.map.has(BACKUP) && !store.sets.includes(BACKUP), "A reset drops the backup without copying the wiped data into it");
  await storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 5 });
  await storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 6 });
  assert(JSON.parse(store.backupRaw()).xp === 0, "Writes after a reset copy only the restarted profile, never the wiped one");
  const merging = memoryStore([[PROFILE, record(30)]]);
  const merged = createProfileStorage(merging.kv, now);
  await merged.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 31 });
  const remote: RemoteProgressRepository = {
    async fetch() { return { status: "absent" }; },
    async saveProfile() {}, async saveProgress() {}, async saveLearningItem() {}, async delete() {},
  };
  const coordinator = createProfileCoordinator(merged, remote, () => new Date(now()));
  await coordinator.commitAccount(await coordinator.prepareAccount("a", "merge", () => "a"), () => "a");
  assert(!merging.map.has(BACKUP) && (await merged.loadProfile("guest"))?.xp === 0,
    "After a merge the guest starts over with no backup that could bring the merged progress back");
}

/** The learner's "reset my data" action, end to end on the real profile storage. */
async function runAppResetTests() {
  const { app, deps } = fixture();
  const store = memoryStore();
  const storage = createProfileStorage(store.kv, now);
  let writingCleared = 0;
  let writingFails = false;
  Object.assign(deps.local, {
    loadProfile: storage.loadProfile, saveProfile: storage.saveProfile, resetProfile: storage.resetProfile,
    clearWritingAttempts: async () => { if (writingFails) throw new Error("disk"); writingCleared++; },
  });
  await app.progress.hydrate();
  await app.progress.beginProfileTransition();
  app.progress.activateProfile("guest", { ...DEFAULT_USER_DATA, xp: 15 });
  store.map.set(PROFILE, record(15));
  await storage.saveProfile("guest", { ...DEFAULT_USER_DATA, xp: 15 });
  store.failing.add(BACKUP);
  const failed = await app.data.clearAllLocalData();
  assert(!failed.success && app.progress.getSnapshot().userData.xp === 15 && JSON.parse(store.map.get(PROFILE)!).xp === 15
    && writingCleared === 0, "A reset whose backup cannot be dropped keeps the profile in memory, on disk and its writing");
  store.failing.delete(BACKUP);
  writingFails = true;
  const unfinished = await app.data.clearAllLocalData();
  await app.progress.replaceManagedProfile({ ...app.progress.getSnapshot().userData, soundEnabled: false });
  assert(!unfinished.success && app.progress.getSnapshot().userData.xp === 0 && JSON.parse(store.map.get(PROFILE)!).xp === 0,
    "A reset whose writing cannot be cleared keeps the restarted profile and is reported unfinished");
  writingFails = false;
  store.sets.length = 0;
  const reset = await app.data.clearAllLocalData();
  assert(reset.success && app.progress.getSnapshot().userData.xp === 0 && JSON.parse(store.map.get(PROFILE)!).xp === 0
    && !store.map.has(BACKUP) && !store.sets.includes(BACKUP) && writingCleared === 1,
    "Resetting the guest starts it over with no backup of the wiped data");
}

export async function runProfileBackupTests() {
  await runCopyTests();
  await runRestoreTests();
  await runOrderingTests();
  await runFailureTests();
  await runDeletionTests();
  await runAppResetTests();
}
