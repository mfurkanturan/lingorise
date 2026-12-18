import { rolloverToToday } from "../domain/gamification/dailyRollover";
import { UserData } from "../domain/models/user";
import { DEFAULT_USER_DATA } from "../domain/user/normalization";
import { ApplicationDependencies } from "./ports";
import { createProgressNotices } from "./progressNotices";

export interface ProfileGateHost {
  getUserData(): UserData;
  /** Makes `data` the in-memory profile, resets badge bookkeeping, marks hydration done and emits. */
  load(data: UserData): void;
  emit(): void;
  notices: ReturnType<typeof createProgressNotices>;
  /** Gives a running cloud upload a short chance to finish before the profile changes. */
  settleCloud(): Promise<void>;
}

/**
 * Managed guest/account profiles. Once enabled, only the active profile may
 * accept writes. Auth can change before its listener runs, so identity is
 * checked against the active profile at every write as well as during
 * transitions. Writes are queued so a transition can wait for them.
 */
export function createProfileGate(deps: ApplicationDependencies, host: ProfileGateHost) {
  let managed = false;
  let activeProfile: string | null = null;
  let inTransition = false;
  let pendingWrites: Promise<void> = Promise.resolve();
  let queuedWriteError: unknown = null;

  const canWrite = () => !inTransition && (!managed ||
    (activeProfile === "guest" ? !deps.account.current() : activeProfile === `account:${deps.account.current()?.uid}`));

  const enqueueWrite = (write: () => Promise<void>) => {
    pendingWrites = pendingWrites.then(async () => {
      if (queuedWriteError) return;
      await write();
    }).catch(error => {
      queuedWriteError = error;
      host.notices.noteSaveOutcome(false);
      host.notices.setSaveFailureNotice("saveQueueFailed");
    });
  };

  async function beginTransition() {
    managed = true;
    inTransition = true;
    host.emit();
    await pendingWrites;
    await deps.local.flushWritingAttempts?.();
    await host.settleCloud();
    if (queuedWriteError) {
      // Save the newest in-memory snapshot, including changes queued after the
      // failed write. Never report a completed transition while it is unsaved.
      // The cloud copy catches up from this local copy on the account's next sign-in.
      const owner = activeProfile;
      if (!owner || !deps.local.saveProfile) throw queuedWriteError;
      await deps.local.saveProfile(owner, host.getUserData());
      queuedWriteError = null;
      host.notices.clearSaveFailureNotice();
    }
  }

  // Each copy of a profile counts its own XP under a source of its own (see sourceCounters).
  const newCounterSource = (profile: string) =>
    `${profile === "guest" ? "guest" : "device"}:${deps.clock.now().toString(36)}${Math.floor(deps.random.next() * 2 ** 48).toString(36)}`;

  function activate(profile: string, data: UserData) {
    activeProfile = profile;
    inTransition = false;
    const counted = data.counterSource ? data : { ...data, counterSource: newCounterSource(profile) };
    host.load(rolloverToToday(counted, deps.clock.nowDate()).data);
  }

  async function clear(): Promise<{ success: boolean; data: UserData }> {
    const owner = activeProfile;
    const original = host.getUserData();
    if (!managed || !owner || !canWrite() || !deps.local.saveProfile) return { success: false, data: original };
    try {
      await beginTransition();
      let replacement = DEFAULT_USER_DATA;
      if (owner.startsWith("account:")) {
        const uid = owner.slice("account:".length);
        if (deps.account.current()?.uid !== uid) throw new Error("Account changed");
        const remote = await deps.remote.fetch(uid);
        if (remote.status === "failed") throw remote.error;
        if (remote.status === "found") replacement = { ...remote.data, activeSession: null };
        if (deps.account.current()?.uid !== uid) throw new Error("Account changed");
      }
      await deps.local.clearWritingAttempts?.(owner);
      await deps.local.saveProfile(owner, replacement);
      if ((owner === "guest" && deps.account.current()) || (owner.startsWith("account:") && owner !== `account:${deps.account.current()?.uid}`)) throw new Error("Account changed");
      activate(owner, replacement);
      return { success: true, data: replacement };
    } catch {
      if ((owner === "guest" && !deps.account.current()) || owner === `account:${deps.account.current()?.uid}`) activate(owner, original);
      return { success: false, data: original };
    }
  }

  /** Waits for queued writes; true when all of them succeeded. */
  async function settle(): Promise<boolean> {
    await pendingWrites;
    return queuedWriteError === null;
  }

  async function refresh(refreshUnmanaged: () => Promise<void>) {
    if (!managed) return refreshUnmanaged();
    if (!canWrite() || !activeProfile || !deps.local.loadProfile) return;
    await pendingWrites;
    if (queuedWriteError) throw queuedWriteError;
    const owner = activeProfile;
    const data = await deps.local.loadProfile(owner);
    if (!canWrite() || activeProfile !== owner) return;
    activate(owner, rolloverToToday(data ?? DEFAULT_USER_DATA, deps.clock.nowDate()).data);
  }

  return {
    isManaged: () => managed,
    getActiveProfile: () => activeProfile,
    isInTransition: () => inTransition,
    canWrite,
    enqueueWrite,
    beginTransition,
    activate,
    /** Gives data without a counter source one of its own for the active profile. */
    withCounterSource: (data: UserData) => data.counterSource || !activeProfile
      ? data
      : { ...data, counterSource: newCounterSource(activeProfile) },
    clear,
    settle,
    refresh,
    getManagedProfile: () => managed ? activeProfile : null,
    getWritableProfile: () => managed && canWrite() ? activeProfile : null,
  };
}
