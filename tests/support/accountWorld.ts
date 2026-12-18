/**
 * A simulated world for guest/account scenarios: several devices, each with
 * its own application, local storage and sign-in, sharing one in-memory cloud.
 *
 * Next to the real application it keeps an oracle: every answer a device
 * records is an event owned by the profile it was earned in (a guest or an
 * account). Imports move a guest's events into an account. The invariants
 * compare what the application shows and stores against that oracle.
 */
import { createApplication } from "../../src/application/createApplication";
import { Account, ApplicationDependencies } from "../../src/application/ports";
import { MeaningMatchQuestion } from "../../src/domain/models/content";
import { UserData } from "../../src/domain/models/user";
import { mergeForUpload } from "../../src/domain/sync/progressMerge";
import { normalizeUserData } from "../../src/domain/user/normalization";
import { allQuestions } from "./bundledCatalogue";

type App = ReturnType<typeof createApplication>;
type Remote = ApplicationDependencies["remote"];
type Pending = { uid: string; data: UserData; choice: "merge" | "account" };
interface EarnedEvent { id: number; device: string; word: string; xp: number }

const DAY = 24 * 60 * 60 * 1000;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const failure = (code: string) => Object.assign(new Error(code), { code });
const pause = () => new Promise<void>(resolve => setImmediate(resolve));

export class AccountWorld {
  now = Date.parse("2026-10-05T09:00:00Z");
  readonly cloud = new Map<string, UserData>();
  readonly tombstones = new Set<string>();
  readonly credentials = new Map<string, string>();
  readonly deletedAccounts = new Set<string>();
  readonly events = new Map<string, Map<number, EarnedEvent>>();
  readonly devices: Device[] = [];
  readonly violations: string[] = [];
  /** A shared deterministic sequence, so no two profile copies draw the same counter source. */
  randomDraws = 1;
  private nextEvent = 1;
  private nextQuestion = 0;
  private readonly questions = allQuestions.filter(question => question.level === "A1");

  device(name: string): Device {
    const device = new Device(this, name);
    this.devices.push(device);
    return device;
  }

  /** Lets every pending promise, auth event and queued write run. */
  async settle(rounds = 60) {
    for (let i = 0; i < rounds; i++) await pause();
  }

  advance(ms: number) { this.now += ms; }
  advanceDays(days: number) { this.now += days * DAY; }

  /** A word nobody has answered yet, so every event's word tells whose it is. */
  freshQuestion(): MeaningMatchQuestion {
    const question = this.questions[this.nextQuestion % this.questions.length];
    this.nextQuestion++;
    return question;
  }

  record(owner: string, device: string, word: string, xp: number) {
    const id = this.nextEvent++;
    this.ownerEvents(owner).set(id, { id, device, word, xp });
  }

  ownerEvents(owner: string) {
    if (!this.events.has(owner)) this.events.set(owner, new Map());
    return this.events.get(owner)!;
  }

  /** The oracle side of an import: the account now owns the guest's events. */
  importGuest(guestOwner: string, uid: string) {
    const account = this.ownerEvents(`account:${uid}`);
    for (const [id, event] of this.ownerEvents(guestOwner)) account.set(id, event);
  }

  words(owner: string) { return new Set([...this.ownerEvents(owner).values()].map(event => event.word)); }
  xp(owner: string) { return [...this.ownerEvents(owner).values()].reduce((sum, event) => sum + event.xp, 0); }

  violate(message: string) {
    if (!this.violations.includes(message)) this.violations.push(message);
  }

  /**
   * Checks what every device shows right now: a profile never holds words
   * that belong to another profile, and never lost what it earned itself.
   */
  checkLocal() {
    for (const device of this.devices) {
      const owner = device.owner();
      if (!owner || device.app.profileSwitch!.getState().stage !== "ready") continue;
      const view = device.app.progress.getSnapshot().userData;
      const allowed = this.words(owner);
      const foreign = view.solvedQuestionIds.filter(id => !allowed.has(id));
      if (foreign.length) this.violate(`${device.name}: ${owner} shows ${foreign.length} words from another profile`);
      const own = [...this.ownerEvents(owner).values()].filter(event => event.device === device.name);
      const missing = own.filter(event => !view.solvedQuestionIds.includes(event.word));
      if (missing.length) this.violate(`${device.name}: ${owner} lost ${missing.length} words earned on this device`);
    }
  }

  /**
   * Brings everything online, lets every signed-in device pull and upload,
   * then checks each account in the cloud matches the oracle exactly.
   */
  async converge() {
    for (const device of this.devices) device.goOnline();
    await this.settle();
    // A copy kept on a device after signing out reaches the cloud the next time
    // its owner signs in there; assume every owner eventually does.
    for (const device of this.devices) {
      for (const profile of [...device.storage.keys()]) {
        const uid = profile.startsWith("account:") ? profile.slice("account:".length) : null;
        if (!uid || this.deletedAccounts.has(uid) || device.account?.uid === uid || !this.credentials.has(uid)) continue;
        if (device.account) await device.signOut();
        await device.signIn(uid);
        if (device.stage() === "choice") await device.choose("account");
      }
    }
    for (const device of this.devices) if (device.account) await device.restart();
    await this.settle();
    for (const device of this.devices) if (device.account && device.isReady()) device.touch();
    await this.settle();
    for (const [owner] of this.events) {
      if (!owner.startsWith("account:")) continue;
      const uid = owner.slice("account:".length);
      const stored = this.cloud.get(uid);
      if (this.deletedAccounts.has(uid)) {
        if (stored) this.violate(`${uid}: a deleted account came back in the cloud`);
        for (const device of this.devices) {
          if (device.storage.has(`account:${uid}`)) this.violate(`${device.name}: keeps a device copy of deleted ${uid}`);
        }
        continue;
      }
      if (!stored) { if (this.words(owner).size) this.violate(`${uid}: progress never reached the cloud`); continue; }
      const expected = this.words(owner);
      const missing = [...expected].filter(word => !stored.solvedQuestionIds.includes(word));
      if (missing.length) this.violate(`${uid}: cloud lost ${missing.length} words`);
      if (stored.xp !== this.xp(owner)) this.violate(`${uid}: cloud XP ${stored.xp}, earned ${this.xp(owner)}`);
    }
    this.checkLocal();
  }
}

export class Device {
  app!: App;
  readonly storage = new Map<string, UserData>();
  readonly pending = new Map<string, Pending>();
  account: Account | null = null;
  signedInAt = 0;
  online = true;
  /** Makes the next credential deletion fail after the data is gone (a partial deletion). */
  refuseCredentialDeletion = false;
  /** Bumped when this device's guest starts over, so a fresh guest is a new oracle owner. */
  guestEpoch = 0;
  private boot = 0;
  private waiters: Array<() => void> = [];
  listener: ((account: Account | null) => void) | null = null;

  constructor(readonly world: AccountWorld, readonly name: string) {
    this.start();
  }

  guestOwner() { return `guest:${this.name}#${this.guestEpoch}`; }

  /** The oracle owner of the profile this device has open. */
  owner(): string | null {
    const profile = this.app.profileSwitch!.getState().profile;
    if (profile === "guest") return this.guestOwner();
    return profile.startsWith("account:") ? profile : null;
  }

  isReady() { return this.app.profileSwitch!.getState().stage === "ready"; }
  stage() { return this.app.profileSwitch!.getState().stage; }
  view() { return this.app.progress.getSnapshot().userData; }

  goOffline() { this.online = false; }
  goOnline() {
    this.online = true;
    const waiting = this.waiters;
    this.waiters = [];
    waiting.forEach(resolve => resolve());
  }

  /** Answers fresh words correctly and records what they earned in the oracle. */
  answer(count = 1) {
    const owner = this.owner();
    if (!owner || !this.isReady()) throw new Error(`${this.name} has no open profile`);
    for (let i = 0; i < count; i++) {
      const question = this.world.freshQuestion();
      const before = this.view().xp;
      this.app.progress.getSnapshot().recordAnswer({
        question, picked: question.meaning || question.answer || "", xpReward: 10, sessionMode: "PRACTICE",
      });
      this.world.record(owner, this.name, question.id, this.view().xp - before);
    }
  }

  /** Answers a word chosen by the scenario, e.g. one another profile already knows. */
  answerWord(question: MeaningMatchQuestion) {
    const owner = this.owner();
    if (!owner || !this.isReady()) throw new Error(`${this.name} has no open profile`);
    const before = this.view().xp;
    this.app.progress.getSnapshot().recordAnswer({
      question, picked: question.meaning || question.answer || "", xpReward: 10, sessionMode: "PRACTICE",
    });
    this.world.record(owner, this.name, question.id, this.view().xp - before);
  }

  /** A harmless change that makes a signed-in device upload its copy. */
  touch() {
    const snapshot = this.app.progress.getSnapshot();
    snapshot.setReduceMotion(!snapshot.userData.reduceMotion);
  }

  async signIn(uid: string) {
    if (!this.world.credentials.has(uid)) throw new Error(`no account ${uid}`);
    const guest = this.guestOwner();
    const known = this.knownAccountWords(uid);
    await this.app.account.login(uid, "secret");
    await this.world.settle();
    this.recordImportIfAny(guest, uid, known);
  }

  /** What the app can know about an account when signing in: the cloud copy and this device's copy. */
  private knownAccountWords(uid: string) {
    return new Set([...(this.world.cloud.get(uid)?.solvedQuestionIds ?? []), ...(this.storage.get(`account:${uid}`)?.solvedQuestionIds ?? [])]);
  }

  async register(uid: string) {
    const guest = this.guestOwner();
    await this.app.account.register(uid, "secret", uid);
    await this.world.settle();
    this.recordImportIfAny(guest, uid, new Set());
  }

  async choose(choice: "merge" | "account") {
    const guest = this.guestOwner();
    const uid = this.account?.uid;
    await this.app.profileSwitch!.chooseAccount(choice);
    await this.world.settle();
    if (uid && choice === "merge" && this.isReady()) this.completeImport(guest, uid);
  }

  async retry() {
    const guest = this.guestOwner();
    this.app.profileSwitch!.retry();
    await this.world.settle();
    if (this.account) this.recordImportIfAny(guest, this.account.uid, this.knownAccountWords(this.account.uid));
  }

  async signOut() {
    await this.app.signOutProfile();
    await this.world.settle();
  }

  async deleteAccount() {
    const uid = this.account?.uid;
    try {
      await this.app.deleteAccountProfile();
      if (uid) this.world.deletedAccounts.add(uid);
    } catch (error) {
      if ((error as Error).name === "PartialAccountDeletionError" && uid) this.world.deletedAccounts.add(uid);
      else throw error;
    } finally {
      await this.world.settle();
    }
  }

  /** Kills the app (in-memory state and unfinished cloud writes are gone) and starts it again. */
  async restart() {
    this.listener = null;
    this.waiters = [];
    this.start();
    await this.world.settle();
  }

  /**
   * When a sign-in opened the account without asking, the specification says
   * the guest's progress went with it if the account had none of its own
   * that the app could know about (`known`: the cloud and this device's copy).
   */
  private recordImportIfAny(guest: string, uid: string, known: Set<string>) {
    if (!this.isReady() || this.owner() !== `account:${uid}`) return;
    const guestWords = this.world.words(guest);
    if (!guestWords.size) return;
    const account = this.world.words(`account:${uid}`);
    if ([...guestWords].every(word => account.has(word))) return;
    if (known.size === 0) return this.completeImport(guest, uid);
    this.world.violate(`${this.name}: signed in to ${uid} with guest progress waiting, without asking`);
  }

  /**
   * For an interrupted import, the outcome decides: if the account now shows
   * every guest word, the import happened.
   */
  adoptImportIfVisible(guest: string, uid: string) {
    const words = this.world.words(guest);
    if (words.size && [...words].every(word => this.view().solvedQuestionIds.includes(word))) this.completeImport(guest, uid);
  }

  /** After an import the guest starts over (specification S3/S4/S10). */
  private completeImport(guest: string, uid: string) {
    this.world.importGuest(guest, uid);
    this.guestEpoch++;
  }

  private start() {
    const boot = ++this.boot;
    const alive = () => boot === this.boot;
    this.app = createApplication(this.dependencies(alive), allQuestions, "test");
    this.app.profileSwitch!.start();
  }

  async reachable(alive: () => boolean) {
    if (!this.online) await new Promise<void>(resolve => this.waiters.push(resolve));
    if (!alive()) await new Promise(() => {});
  }

  emit(account: Account | null) {
    setImmediate(() => this.listener?.(account));
  }

  private dependencies(alive: () => boolean): ApplicationDependencies {
    return deviceDependencies(this.world, this, alive);
  }
}

function deviceDependencies(world: AccountWorld, device: Device, alive: () => boolean): ApplicationDependencies {
  const own = (uid: string) => {
    if (device.account?.uid !== uid) throw failure("permission-denied");
    if (world.tombstones.has(uid)) throw failure("permission-denied");
  };
  const remote: Remote = {
    async fetch(uid) {
      if (!device.online) return { status: "failed", error: failure("unavailable") };
      if (device.account?.uid !== uid) return { status: "failed", error: failure("permission-denied") };
      const stored = world.cloud.get(uid);
      if (stored) return { status: "found", data: normalizeUserData(clone(stored), () => world.now) };
      return world.tombstones.has(uid) ? { status: "deleted" } : { status: "absent" };
    },
    async saveProfile(uid, data) {
      await device.reachable(alive);
      own(uid);
      const existing = world.cloud.get(uid);
      const merged = existing ? mergeForUpload(data, normalizeUserData(clone(existing), () => world.now), new Date(world.now)) : data;
      const stored = { ...clone(merged), activeSession: null, lastCompletedWord: undefined, counterSource: undefined };
      world.cloud.set(uid, stored);
      return clone(stored);
    },
    async saveProgress(uid) { await device.reachable(alive); own(uid); },
    async saveLearningItem(uid) { await device.reachable(alive); own(uid); },
    async delete(uid) {
      if (!device.online) throw failure("unavailable");
      if (device.account?.uid !== uid) throw failure("permission-denied");
      world.tombstones.add(uid);
      world.cloud.delete(uid);
    },
  };
  return {
    local: {
      async load() { return normalizeUserData({}, () => world.now); },
      async save() { return true; },
      async clear() { return { success: true, data: normalizeUserData({}, () => world.now) }; },
      async loadProfile(profile) { return device.storage.has(profile) ? clone(device.storage.get(profile)!) : null; },
      async saveProfile(profile, data) { if (alive()) device.storage.set(profile, clone(data)); },
      async removeProfile(profile) { device.storage.delete(profile); },
      async backupLegacyProfile() { return false; },
      async loadPending(uid) { return device.pending.has(uid) ? clone(device.pending.get(uid)!) : null; },
      async savePending(pending) { device.pending.set(pending.uid, clone(pending)); },
      async clearPending(uid) { device.pending.delete(uid); },
      async clearWritingAttempts() {},
    },
    remote,
    account: {
      current: () => device.account,
      subscribe(listener) {
        device.listener = listener;
        device.emit(device.account);
        return () => { if (device.listener === listener) device.listener = null; };
      },
      async register(uid, _password, name) {
        if (!device.online) throw failure("auth/network-request-failed");
        if (world.credentials.has(uid)) throw failure("auth/email-already-in-use");
        world.credentials.set(uid, "secret");
        device.account = { uid, email: `${uid}@example.test`, displayName: name, emailVerified: false };
        device.signedInAt = world.now;
        device.emit(device.account);
        return device.account;
      },
      async login(uid) {
        if (!device.online) throw failure("auth/network-request-failed");
        if (!world.credentials.has(uid)) throw failure("auth/user-not-found");
        device.account = { uid, email: `${uid}@example.test`, displayName: uid, emailVerified: false };
        device.signedInAt = world.now;
        device.emit(device.account);
        return device.account;
      },
      async logout() { device.account = null; device.emit(null); },
      async resetPassword() {}, async sendVerificationEmail() {}, async updateDisplayName() {},
      async lastSignInAt() { return device.signedInAt; },
      async deleteCredential(uid) {
        if (!device.online) throw failure("auth/network-request-failed");
        if (!world.credentials.has(uid)) throw failure("auth/user-not-found");
        if (world.now - device.signedInAt > 5 * 60 * 1000 || device.refuseCredentialDeletion) throw failure("auth/requires-recent-login");
        world.credentials.delete(uid);
        device.account = null;
        device.emit(null);
      },
    },
    catalogue: { async load(level) { return { questions: allQuestions.filter(question => question.level === level), version: "test", source: "bundled" }; } },
    clock: {
      now: () => world.now, nowDate: () => new Date(world.now), wallNow: () => world.now,
      todayISO: () => new Date(world.now).toISOString().slice(0, 10),
      sleep: () => pause(),
    },
    random: { next: () => (world.randomDraws = (world.randomDraws * 9301 + 49297) % 233280) / 233280 },
    telemetry: { track() {}, async clear() {} },
    notifications: { async scheduleDailyReminder() { return true; }, async cancelDailyReminder() {} },
    backup: { async export() { return true; } },
    speech: { async speak() {}, async stop() {} },
  };
}
