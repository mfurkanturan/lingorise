import { RolloverResult } from "../domain/gamification/dailyRollover";
import { UserData } from "../domain/models/user";
import { RemoteUserDataResult } from "../domain/sync/remoteSync";
import { DEFAULT_USER_DATA } from "../domain/user/normalization";
import { ApplicationDependencies } from "./ports";
import { createProgressNotices } from "./progressNotices";

export interface ProfileGateHost {
  rollDay: (data: UserData) => RolloverResult;
  getUserData(): UserData;
  /** Makes `data` the in-memory profile, resets badge bookkeeping, marks hydration done and emits. */
  load(data: UserData): void;
  emit(): void;
  notices: ReturnType<typeof createProgressNotices>;
  /** Gives a running cloud upload a short chance to finish before the profile changes. */
  settleCloud(): Promise<void>;
}

const ACCOUNT_PREFIX = "account:";

/** The account a profile belongs to; null for a profile that is not an account's. */
function accountUid(profile: string) {
  return profile.startsWith(ACCOUNT_PREFIX) ? profile.slice(ACCOUNT_PREFIX.length) : null;
}

/** Whether `profile` belongs to whoever is signed in right now (the guest profile: nobody). */
function isCurrentOwner(deps: ApplicationDependencies, profile: string | null) {
  return profile === "guest" ? !deps.account.current() : profile === `${ACCOUNT_PREFIX}${deps.account.current()?.uid}`;
}

/** Whether a guest or account profile no longer belongs to whoever is signed in. */
function hasLostOwner(deps: ApplicationDependencies, profile: string) {
  return (profile === "guest" || profile.startsWith(ACCOUNT_PREFIX)) && !isCurrentOwner(deps, profile);
}

// Each copy of a profile counts its own XP under a source of its own (see sourceCounters).
function newCounterSource(deps: ApplicationDependencies, profile: string) {
  const stamp = deps.clock.now().toString(36);
  const nonce = Math.floor(deps.random.next() * 2 ** 48).toString(36);
  return `${profile === "guest" ? "guest" : "device"}:${stamp}${nonce}`;
}

function withOwnCounterSource(deps: ApplicationDependencies, data: UserData, profile: string | null) {
  return data.counterSource || !profile ? data : { ...data, counterSource: newCounterSource(deps, profile) };
}

function assertSignedIn(deps: ApplicationDependencies, uid: string) {
  if (deps.account.current()?.uid !== uid) throw new Error("Account changed");
}

/** A cleared account profile starts again from its cloud copy, without the in-progress practice. */
function cloudCopyOrEmpty(remote: RemoteUserDataResult, empty = DEFAULT_USER_DATA): UserData {
  if (remote.status === "failed") throw remote.error;
  return remote.status === "found" ? { ...remote.data, activeSession: null } : empty;
}

/**
 * Serialises profile writes. After a failed write the rest are skipped until
 * a transition saves the in-memory snapshot and clears the error.
 */
function createWriteQueue(notices: ProfileGateHost["notices"]) {
  let pendingWrites: Promise<void> = Promise.resolve();
  let queuedWriteError: unknown = null;
  return {
    enqueue(write: () => Promise<void>) {
      pendingWrites = pendingWrites.then(async () => {
        if (queuedWriteError) return;
        await write();
      }).catch(error => {
        queuedWriteError = error;
        notices.noteSaveOutcome(false);
        notices.setSaveFailureNotice("saveQueueFailed");
      });
    },
    /** The queue as it stands now; resolves once the writes queued so far are done. */
    drained: () => pendingWrites,
    error: () => queuedWriteError,
    clearError() { queuedWriteError = null; },
  };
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
  const writes = createWriteQueue(host.notices);

  const canWrite = () => !inTransition && (!managed || isCurrentOwner(deps, activeProfile));

  async function beginTransition() {
    managed = true;
    inTransition = true;
    host.emit();
    await writes.drained();
    await deps.local.flushWritingAttempts?.();
    await host.settleCloud();
    if (writes.error()) {
      // Save the newest in-memory snapshot, including changes queued after the
      // failed write. Never report a completed transition while it is unsaved.
      // The cloud copy catches up from this local copy on the account's next sign-in.
      const owner = activeProfile;
      if (!owner || !deps.local.saveProfile) throw writes.error();
      await deps.local.saveProfile(owner, host.getUserData());
      writes.clearError();
      host.notices.clearSaveFailureNotice();
    }
  }

  function activate(profile: string, data: UserData) {
    activeProfile = profile;
    inTransition = false;
    const counted = data.counterSource ? data : { ...data, counterSource: newCounterSource(deps, profile) };
    host.load(host.rollDay(counted).data);
  }

  async function clear(): Promise<{ success: boolean; data: UserData }> {
    const owner = activeProfile;
    const original = host.getUserData();
    if (!managed || !owner || !canWrite() || !deps.local.saveProfile) return { success: false, data: original };
    try {
      await beginTransition();
      const uid = accountUid(owner);
      let replacement = deps.initialProfile ?? DEFAULT_USER_DATA;
      if (uid !== null) {
        assertSignedIn(deps, uid);
        replacement = cloudCopyOrEmpty(await deps.remote.fetch(uid), replacement);
        assertSignedIn(deps, uid);
      }
      await (deps.local.resetProfile ?? deps.local.saveProfile)(owner, replacement);
      // Only once the profile has started over, so a failed reset keeps them. If they
      // cannot be cleared the reset still stands; it is reported unfinished, to retry.
      const writingCleared = await deps.local.clearWritingAttempts?.(owner).then(() => true, () => false) ?? true;
      if (hasLostOwner(deps, owner)) throw new Error("Account changed");
      activate(owner, replacement);
      return { success: writingCleared, data: replacement };
    } catch {
      if (isCurrentOwner(deps, owner)) activate(owner, original);
      return { success: false, data: original };
    }
  }

  /** Waits for queued writes; true when all of them succeeded. */
  async function settle(): Promise<boolean> {
    await writes.drained();
    return writes.error() === null;
  }

  async function refresh(refreshUnmanaged: () => Promise<void>) {
    if (!managed) return refreshUnmanaged();
    if (!canWrite() || !activeProfile || !deps.local.loadProfile) return;
    await writes.drained();
    if (writes.error()) throw writes.error();
    const owner = activeProfile;
    const data = await deps.local.loadProfile(owner);
    if (!canWrite() || activeProfile !== owner) return;
    activate(owner, data ?? deps.initialProfile ?? DEFAULT_USER_DATA);
  }

  return {
    isManaged: () => managed,
    getActiveProfile: () => activeProfile,
    isInTransition: () => inTransition,
    canWrite,
    enqueueWrite: writes.enqueue,
    beginTransition,
    activate,
    /** Gives data without a counter source one of its own for the active profile. */
    withCounterSource: (data: UserData) => withOwnCounterSource(deps, data, activeProfile),
    clear,
    settle,
    refresh,
    getManagedProfile: () => managed ? activeProfile : null,
    getWritableProfile: () => managed && canWrite() ? activeProfile : null,
  };
}
