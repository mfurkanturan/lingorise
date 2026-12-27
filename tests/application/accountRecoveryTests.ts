import { Account } from "../../src/application/ports";
import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { assert } from "../support/assertions";
import { tick, until, user, world } from "./accountTransitionTests";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const offline = { status: "failed" as const, error: Object.assign(new Error("offline"), { code: "unavailable" }) };
const base = { ...clone(DEFAULT_USER_DATA), onboardingCompleted: true };
const settled = (app: ReturnType<typeof world>["app"]) => () => app.profileSwitch!.getState().stage !== "loading";

async function resumedImportKeepsLaterGuestProgress() {
  // An import was interrupted; the learner then practised again as a guest.
  const { app, state, signIn } = world();
  state.pending.set("u1", { uid: "u1", choice: "merge", data: { ...base, xp: 40, solvedQuestionIds: ["imported"] } });
  state.profiles.set("guest", { ...base, xp: 60, solvedQuestionIds: ["imported", "later"] });
  app.profileSwitch!.start();
  signIn(user);
  await until(settled(app));
  const account = state.profiles.get("account:u1");
  assert(account?.solvedQuestionIds.includes("later") === true, "Resuming an import keeps guest progress earned after the interruption");
  assert(state.profiles.get("guest")?.solvedQuestionIds.length === 0 && !state.pending.has("u1"), "The resumed import clears the guest and its journal");
}

async function pendingRecoveryOpensCacheOffline() {
  const { app, state, signIn } = world();
  state.pending.set("u1", { uid: "u1", choice: "account", data: { ...base, xp: 40 } });
  state.profiles.set("account:u1", { ...base, xp: 40 });
  state.remote = offline;
  app.profileSwitch!.start();
  signIn(user);
  await until(settled(app));
  assert(app.profileSwitch!.getState().stage === "ready" && app.profileSwitch!.getState().profile === "account:u1", "An unfinished commit does not block opening the account's device copy offline");
  assert(state.pending.has("u1"), "The journal stays until the commit can finish online");
}

async function interruptedDeletionFinishesCleanup() {
  const { app, state, signIn } = world();
  state.profiles.set("account:u1", { ...base, xp: 40 });
  state.remote = { status: "deleted" };
  app.profileSwitch!.start();
  signIn(user);
  await until(() => state.calls.includes("auth.delete"));
  const cleanup = state.calls.indexOf("remote.delete");
  assert(cleanup >= 0 && cleanup < state.calls.indexOf("auth.delete"), "A deleted account's cloud data is removed again before its credential");
}

async function declinedMergeDoesNotFollowToNewAccount() {
  const { app, state, signIn } = world();
  const other: Account = { ...user, uid: "u2", email: "u2@example.test" };
  state.profiles.set("guest", { ...base, xp: 40, solvedQuestionIds: ["guest-word"] });
  state.remoteByUid.u1 = { status: "found", data: { ...base, xp: 90, solvedQuestionIds: ["account-word"] } };
  app.profileSwitch!.start();
  signIn(null);
  await until(() => app.profileSwitch!.getState().stage === "ready");
  signIn(user);
  await until(() => app.profileSwitch!.getState().stage === "choice");
  await app.profileSwitch!.chooseAccount("account");
  signIn(null);
  await until(() => app.profileSwitch!.getState().profile === "guest");
  signIn(other);
  await until(() => app.profileSwitch!.getState().profile === "account:u2");
  assert(app.profileSwitch!.getState().stage === "ready", "A new account takes the guest's progress without repeating an earlier account's question");
}

async function failedUploadIsRetried() {
  const { app, state } = world();
  state.signedIn = user; state.failUploads = 1; state.instantSleep = true;
  await app.progress.beginProfileTransition();
  app.progress.activateProfile("account:u1", { ...base, xp: 40 });
  // A change the cloud copy holds: a write that changes nothing synced is not uploaded.
  app.progress.getSnapshot().setLocale("en");
  await until(() => state.calls.filter(call => call === "remote.profile").length >= 2);
  assert(state.calls.filter(call => call === "remote.profile").length === 2 && state.calls.includes("remote.progress"), "A failed upload is retried without waiting for another change");
}

async function restoredBackupCountsUnderItsOwnSource() {
  const { app, state } = world();
  state.signedIn = user;
  await app.progress.beginProfileTransition();
  app.progress.activateProfile("account:u1", { ...base, xp: 40 });
  await app.data.importUserDataJSON(JSON.stringify({ data: { ...base, xp: 70, counterSource: "device:other" } }));
  await tick();
  const source = app.progress.getSnapshot().userData.counterSource;
  assert(Boolean(source) && source !== "device:other", "A restored backup counts under a source of its own, not the exporting device's");
}

export async function runAccountRecoveryTests() {
  await resumedImportKeepsLaterGuestProgress();
  await pendingRecoveryOpensCacheOffline();
  await interruptedDeletionFinishesCleanup();
  await declinedMergeDoesNotFollowToNewAccount();
  await failedUploadIsRetried();
  await restoredBackupCountsUnderItsOwnSource();
}
