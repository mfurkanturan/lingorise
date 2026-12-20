import { PartialAccountDeletionError } from "../../src/application/account";
import { createApplication } from "../../src/application/createApplication";
import { Account, ApplicationDependencies } from "../../src/application/ports";
import { UserData } from "../../src/domain/models/user";
import { mergeForUpload } from "../../src/domain/sync/progressMerge";
import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { allQuestions } from "../support/bundledCatalogue";
import { assert } from "../support/assertions";

const epoch = Date.parse("2026-10-05T12:00:00Z");
export const user: Account = { uid: "u1", email: "u1@example.test", displayName: "U", emailVerified: false };
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
export const tick = () => new Promise<void>(resolve => setTimeout(resolve, 5));

/** A full application over in-memory profile storage, a scriptable cloud and a scriptable account. */
export function world() {
  const state = {
    profiles: new Map<string, UserData>(),
    signedIn: null as Account | null,
    remote: { status: "absent" } as Awaited<ReturnType<ApplicationDependencies["remote"]["fetch"]>>,
    hangUploads: false, uploadDelayMs: 0, failCredential: false, failUploads: 0, instantSleep: false,
    remoteByUid: {} as Record<string, Awaited<ReturnType<ApplicationDependencies["remote"]["fetch"]>>>,
    pending: new Map<string, { uid: string; data: UserData; choice: "merge" | "account" }>(),
    calls: [] as string[],
    listener: null as ((account: Account | null) => void) | null,
  };
  const upload = (name: string) => async () => {
    state.calls.push(name);
    if (state.failUploads > 0 && name === "remote.profile") { state.failUploads--; throw Object.assign(new Error("offline"), { code: "unavailable" }); }
    if (state.hangUploads) await new Promise(() => {});
    if (state.uploadDelayMs) await new Promise(resolve => setTimeout(resolve, state.uploadDelayMs));
  };
  const deps = {
    local: {
      async load() { return clone(DEFAULT_USER_DATA); }, async save() { return true; },
      async clear() { return { success: true, data: clone(DEFAULT_USER_DATA) }; },
      async loadProfile(profile: string) { return state.profiles.has(profile) ? clone(state.profiles.get(profile)!) : null; },
      async saveProfile(profile: string, data: UserData) { state.calls.push(`local:${profile}`); state.profiles.set(profile, clone(data)); },
      async removeProfile(profile: string) { state.calls.push(`remove:${profile}`); state.profiles.delete(profile); },
      async clearWritingAttempts(profile?: string) { state.calls.push(`writing:${profile}`); },
      async backupLegacyProfile() { return false; },
      async loadPending(uid: string) { return state.pending.has(uid) ? clone(state.pending.get(uid)!) : null; },
      async savePending(pending: { uid: string; data: UserData; choice: "merge" | "account" }) { state.pending.set(pending.uid, clone(pending)); },
      async clearPending(uid: string) { state.calls.push(`clearPending:${uid}`); state.pending.delete(uid); },
    },
    remote: {
      async fetch(uid: string) { return state.remoteByUid[uid] ?? state.remote; },
      saveProfile: upload("remote.profile"), saveProgress: upload("remote.progress"),
      saveLearningItem: upload("remote.item"), async delete() { state.calls.push("remote.delete"); },
    },
    account: {
      current: () => state.signedIn,
      subscribe(listener: (account: Account | null) => void) { state.listener = listener; return () => { state.listener = null; }; },
      async register() { return user; }, async login() { return user; },
      async logout() { state.calls.push("logout"); state.signedIn = null; state.listener?.(null); },
      async resetPassword() {}, async sendVerificationEmail() {}, async updateDisplayName() {},
      async lastSignInAt() { return epoch; },
      async deleteCredential() {
        state.calls.push("auth.delete");
        if (state.failCredential) throw Object.assign(new Error("recent"), { code: "auth/requires-recent-login" });
      },
    },
    catalogue: { async load(level: string) { return { questions: allQuestions.filter(q => q.level === level), version: "test", source: "bundled" }; } },
    clock: { now: () => epoch, nowDate: () => new Date(epoch), todayISO: () => "2026-10-05", wallNow: () => epoch, sleep: (ms: number) => new Promise<void>(resolve => { setTimeout(resolve, state.instantSleep ? 0 : ms).unref(); }) },
    random: { next: () => 0.5 },
    telemetry: { track() {}, async clear() {} },
    notifications: { async scheduleDailyReminder() { return true; }, async cancelDailyReminder() {} },
    backup: { async export() { return true; } },
    speech: { async speak() {}, async stop() {} },
  } as unknown as ApplicationDependencies;
  const app = createApplication(deps, allQuestions, "test");
  return { app, state, signIn(account: Account | null) { state.signedIn = account; state.listener?.(account); } };
}

export async function until(check: () => boolean, budgetMs = 500) {
  for (let waited = 0; waited < budgetMs && !check(); waited += 5) await tick();
}

export async function runAccountTransitionTests() {
  const progress = { ...clone(DEFAULT_USER_DATA), onboardingCompleted: true, xp: 40, solvedQuestionIds: ["q1"] };

  {
    const { app, state, signIn } = world();
    state.profiles.set("guest", { ...progress, meaningLanguage: "en" });
    app.profileSwitch!.start();
    signIn(null);
    await until(() => app.profileSwitch!.getState().stage === "ready");
    signIn(user);
    await until(() => app.profileSwitch!.getState().profile === "account:u1");
    assert(app.progress.getSnapshot().userData.meaningLanguage === "en" &&
      state.profiles.get("account:u1")?.meaningLanguage === "en" &&
      state.profiles.get("guest")?.meaningLanguage === "tr",
      "Signing up retains the guest's English meanings and initializes a separate fresh guest");
  }

  {
    // Offline: an upload that never settles must not hold back local saves or sign-out.
    const { app, state } = world();
    state.signedIn = user; state.hangUploads = true;
    await app.progress.beginProfileTransition();
    app.progress.activateProfile("account:u1", progress);
    app.progress.getSnapshot().setLocale("tr"); await tick();
    app.progress.getSnapshot().setLocale("en"); await tick();
    app.progress.getSnapshot().setLocale("tr"); await tick();
    assert(state.calls.filter(call => call === "local:account:u1").length === 3, "Every offline change is saved on the device even while a cloud upload waits");
    assert(state.profiles.get("account:u1")?.locale === "tr", "The device copy holds the newest offline change");
    let signedOut = false;
    void app.signOutProfile().then(() => { signedOut = true; });
    // Sign-out gives the upload a few seconds, then goes ahead; the device copy holds everything.
    await until(() => signedOut, 6000);
    assert(signedOut, "Signing out finishes while a cloud upload still waits for the network");
  }
  {
    // Upload coalescing: only the newest snapshot follows the one in flight.
    const { app, state } = world();
    state.signedIn = user; state.uploadDelayMs = 30;
    await app.progress.beginProfileTransition();
    app.progress.activateProfile("account:u1", progress);
    for (const locale of ["tr", "en", "tr", "en"] as const) app.progress.getSnapshot().setLocale(locale);
    await until(() => state.calls.filter(call => call.startsWith("local:")).length === 4);
    await new Promise(resolve => setTimeout(resolve, 150));
    assert(state.calls.filter(call => call === "remote.profile").length <= 2, "Back-to-back changes upload the newest snapshot instead of every one");
  }
  {
    // Restoring a signed-in session offline opens the device copy.
    const { app, state, signIn } = world();
    state.profiles.set("account:u1", progress);
    state.remote = { status: "failed", error: Object.assign(new Error("offline"), { code: "unavailable" }) };
    app.profileSwitch!.start();
    signIn(user);
    await until(() => app.profileSwitch!.getState().stage !== "loading");
    assert(app.profileSwitch!.getState().stage === "ready" && app.profileSwitch!.getState().profile === "account:u1", "An offline restore opens the account copy on this device");
    assert(app.progress.getSnapshot().userData.xp === 40, "The offline restore shows the account's own progress");
  }
  {
    // Offline with guest progress waiting: there is no safe choice without the cloud.
    const { app, state, signIn } = world();
    state.signedIn = null;
    state.profiles.set("guest", { ...progress, solvedQuestionIds: ["guest-word"] });
    state.profiles.set("account:u1", progress);
    app.profileSwitch!.start();
    signIn(null);
    await until(() => app.profileSwitch!.getState().stage === "ready");
    state.remote = { status: "failed", error: Object.assign(new Error("offline"), { code: "unavailable" }) };
    signIn(user);
    await until(() => app.profileSwitch!.getState().stage !== "loading");
    assert(app.profileSwitch!.getState().stage === "error" && app.profileSwitch!.getState().failure === "connection", "A sign-in that needs a merge decision waits for the cloud instead of guessing");
  }
  {
    // A brand-new account takes the guest's progress without a question.
    const { app, state, signIn } = world();
    state.profiles.set("guest", progress);
    app.profileSwitch!.start();
    signIn(null);
    await until(() => app.profileSwitch!.getState().stage === "ready");
    signIn(user);
    await until(() => app.profileSwitch!.getState().stage !== "loading");
    assert(app.profileSwitch!.getState().stage === "ready", "A new account opens without the merge question");
    assert(state.profiles.get("account:u1")?.solvedQuestionIds.includes("q1") === true, "The new account carries the guest's progress");
    assert(state.profiles.get("guest")?.solvedQuestionIds.length === 0, "The guest starts over once its progress is in the account");
  }
  {
    // An account with progress of its own still asks.
    const { app, state, signIn } = world();
    state.profiles.set("guest", progress);
    state.remote = { status: "found", data: { ...clone(DEFAULT_USER_DATA), xp: 90, solvedQuestionIds: ["account-word"] } };
    app.profileSwitch!.start();
    signIn(null);
    await until(() => app.profileSwitch!.getState().stage === "ready");
    signIn(user);
    await until(() => app.profileSwitch!.getState().stage !== "loading");
    assert(app.profileSwitch!.getState().stage === "choice", "An account with its own progress asks before merging guest progress");
  }
  {
    // Partial deletion: the cloud data is gone, so the local copy must not come back.
    const { app, state } = world();
    state.signedIn = user; state.failCredential = true;
    await app.progress.beginProfileTransition();
    app.progress.activateProfile("account:u1", progress);
    state.profiles.set("account:u1", progress);
    let error: unknown;
    try { await app.deleteAccountProfile(); } catch (caught) { error = caught; }
    assert(error instanceof PartialAccountDeletionError, "A refused credential deletion is reported as partial");
    assert(!state.profiles.has("account:u1") && state.calls.includes("writing:account:u1"), "Partial deletion forgets the account's device copy and writing attempts");
    assert(state.calls.includes("logout") && state.signedIn === null, "Partial deletion signs out instead of reopening the deleted account");
    state.calls.length = 0;
    app.progress.getSnapshot().setLocale("tr"); await tick();
    assert(!state.calls.some(call => call.startsWith("remote.")), "Nothing is uploaded again after a partial deletion");
  }
  {
    // Full deletion also clears the account's writing attempts.
    const { app, state } = world();
    state.signedIn = user;
    await app.progress.beginProfileTransition();
    app.progress.activateProfile("account:u1", progress);
    await app.deleteAccountProfile();
    assert(state.calls.includes("remove:account:u1") && state.calls.includes("writing:account:u1"), "Account deletion removes the device copy and writing attempts");
  }
  {
    // Upload merge: cloud progress from another device survives, local settings and favourites win.
    const server = { ...clone(DEFAULT_USER_DATA), xp: 120, solvedQuestionIds: ["other-device"], favoriteWordIds: ["old-favourite"], favoritesChangedAt: { "old-favourite": epoch - 1000 }, soundEnabled: false, settingsChangedAt: { soundEnabled: epoch - 1000 } };
    const local = { ...clone(DEFAULT_USER_DATA), xp: 40, solvedQuestionIds: ["this-device"], favoriteWordIds: [], favoritesChangedAt: { "old-favourite": epoch }, soundEnabled: true, settingsChangedAt: { soundEnabled: epoch } };
    const stored = mergeForUpload(local, server, new Date(epoch));
    assert(stored.xp === 120 && stored.solvedQuestionIds.includes("other-device") && stored.solvedQuestionIds.includes("this-device"), "An upload keeps progress another device already uploaded");
    assert(stored.favoriteWordIds.length === 0 && stored.soundEnabled === true, "An upload keeps this device's newer setting and unfavourited word");
  }
}
