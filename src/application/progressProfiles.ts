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
 * Serialises profile writes. Every write carries the whole profile, so after
 * a failed one the next write that succeeds saves its changes too: each write
 * is tried, and the error stays only until one of them succeeds.
 */
function createWriteQueue(notices: ProfileGateHost["notices"]) {
  let pendingWrites: Promise<void> = Promise.resolve();
  // Wrapped, because a write may be rejected with no reason (undefined, null)
  // and that is a failure all the same.
  let failure: { error: unknown } | null = null;
  /** A write went through: whatever failed before it is saved now. */
  function succeeded() {
    notices.noteQueuedSaveOutcome(true);
    if (failure === null) return;
    failure = null;
    notices.clearSaveFailureNotice();
  }
  function failed(error: unknown) {
    failure = { error };
    notices.noteQueuedSaveOutcome(false);
  }
  return {
    enqueue(write: () => Promise<void>) {
      pendingWrites = pendingWrites.then(write).then(succeeded, failed);
    },
    /**
     * A transition's retry: queued like any write, so two transitions never
     * save at once, but its failure is returned to block the transition. An
     * overlapping transition's retry may already have saved the profile.
     */
    retry(write: () => Promise<void>) {
      const attempt = pendingWrites.then(() => (failure === null ? undefined : write()));
      pendingWrites = attempt.then(succeeded, failed);
      return attempt;
    },
    /** The queue as it stands now; resolves once the writes queued so far are done. */
    drained: () => pendingWrites,
    /** The last write's failure while no write has succeeded since it, otherwise null. */
    failure: () => failure,
  };
}

interface ReloadTarget {
  canWrite(): boolean;
  owner(): string | null;
  /** Changes whenever memory does: at each accepted write and each activation. */
  revision(): number;
  writes: ReturnType<typeof createWriteQueue>;
  activate(profile: string, data: UserData): void;
}

/**
 * Reloads the active profile from disk. A reload applies only while it is the
 * latest one and memory has not changed since it began; otherwise memory, or
 * a later reload, is newer than what it read, and it is dropped.
 */
function createProfileReload(deps: ApplicationDependencies, target: ReloadTarget) {
  let latest = 0;
  return async () => {
    const owner = target.owner();
    if (!target.canWrite() || !owner || !deps.local.loadProfile) return;
    const [mine, seen] = [++latest, target.revision()];
    const current = () =>
      mine === latest && target.revision() === seen && target.canWrite() && target.owner() === owner;
    await target.writes.drained();
    const failure = target.writes.failure();
    if (failure) throw failure.error;
    if (!current()) return;
    let data: UserData | null;
    try { data = await deps.local.loadProfile(owner); } catch (error) {
      if (current()) throw error;
      return;
    }
    if (current()) target.activate(owner, data ?? deps.initialProfile ?? DEFAULT_USER_DATA);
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
  let revision = 0;
  const writes = createWriteQueue(host.notices);

  const canWrite = () => !inTransition && (!managed || isCurrentOwner(deps, activeProfile));

  async function beginTransition() {
    managed = true;
    inTransition = true;
    host.emit();
    await writes.drained();
    await deps.local.flushWritingAttempts?.();
    await host.settleCloud();
    const failure = writes.failure();
    if (failure) {
      // Save the newest in-memory snapshot, including changes queued after the
      // failed write. Never report a completed transition while it is unsaved.
      // The cloud copy catches up from this local copy on the account's next sign-in.
      const [owner, save] = [activeProfile, deps.local.saveProfile];
      if (!owner || !save) throw failure.error;
      await writes.retry(() => save(owner, host.getUserData()));
    }
  }

  function activate(profile: string, data: UserData) {
    revision++;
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
    return writes.failure() === null;
  }

  const reload = createProfileReload(deps, {
    canWrite, owner: () => activeProfile, revision: () => revision, writes, activate,
  });
  const refresh = async (refreshUnmanaged: () => Promise<void>) => (managed ? reload() : refreshUnmanaged());

  return {
    isManaged: () => managed,
    getActiveProfile: () => activeProfile,
    isInTransition: () => inTransition,
    canWrite,
    enqueueWrite(write: () => Promise<void>) { revision++; writes.enqueue(write); },
    /** True while the last write failed and nothing has saved since; a queued write sees every write before it. */
    hasFailedWrite: () => writes.failure() !== null,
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
