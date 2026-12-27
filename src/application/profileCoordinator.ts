import { UserData } from "../domain/models/user";
import { DEFAULT_USER_DATA } from "../domain/user/normalization";
import { GuestProgressChoice, selectAccountProgress } from "../domain/sync/profileTransition";
import { mergeUserData } from "../domain/sync/progressMerge";
import { RemoteProgressRepository } from "./ports";

/** Profile storage methods reject on failure; callers must not continue a transition after an error. */
export interface ProfileStorage {
  loadProfile(profile: string): Promise<UserData | null>;
  saveProfile(profile: string, data: UserData): Promise<void>;
  resetProfile?(profile: string, data: UserData): Promise<void>;
  backupLegacyProfile(): Promise<boolean>;
  readUnassignedLegacyProfile?(): Promise<UserData | null>;
  resolveLegacyProfile?(importAsGuest: boolean): Promise<void>;
  loadPending?(uid: string): Promise<{ uid: string; data: UserData; choice: GuestProgressChoice } | null>;
  savePending?(pending: { uid: string; data: UserData; choice: GuestProgressChoice }): Promise<void>;
  clearPending?(uid: string): Promise<void>;
}

/**
 * Prepares a transition without writing to the cloud. The owner must hold the
 * UI/write barrier until commit has finished, and verify the account identity
 * after every asynchronous step.
 */
export function createProfileCoordinator(
  storage: ProfileStorage, remote: RemoteProgressRepository, now: () => Date, initial = DEFAULT_USER_DATA,
) {
  const accountKey = (uid: string) => `account:${uid}`;
  function ensureIdentity(uid: string, currentUid: () => string | null) {
    if (currentUid() !== uid) throw new Error("Account changed during profile transition");
  }
  return {
    readUnassignedLegacyProfile: () => storage.readUnassignedLegacyProfile?.() ?? Promise.resolve(null),
    resolveLegacyProfile: (importAsGuest: boolean) =>
      storage.resolveLegacyProfile?.(importAsGuest) ?? Promise.resolve(),
    loadAccountCache: (uid: string) => storage.loadProfile(accountKey(uid)),
    async resumePending(uid: string, currentUid: () => string | null) {
      ensureIdentity(uid, currentUid);
      const pending = await storage.loadPending?.(uid);
      ensureIdentity(uid, currentUid);
      if (!pending) return null;
      const [cloud, guest, cache] = await Promise.all([
        remote.fetch(uid), storage.loadProfile("guest"), storage.loadProfile(accountKey(uid)),
      ]);
      ensureIdentity(uid, currentUid);
      // Merge the recorded snapshot with fresh server data, the account's copy on
      // this device and, for an import, the guest as it is now: the learner may
      // have practised as a guest or offline since the interruption, and the
      // commit below clears the guest. Merging is repeat-safe.
      const local = cache ? mergeUserData(pending.data, cache, now()) : pending.data;
      const importing = pending.choice === "merge" ? guest ?? initial : initial;
      const data = selectAccountProgress(
        importing, { cache: local, remote: cloud, empty: initial }, pending.choice, now(),
      );
      return { uid, data, choice: pending.choice };
    },
    async prepareAccount(uid: string, choice: GuestProgressChoice, currentUid: () => string | null) {
      ensureIdentity(uid, currentUid);
      await storage.backupLegacyProfile();
      ensureIdentity(uid, currentUid);
      const [guest, cache, cloud] = await Promise.all([
        storage.loadProfile("guest"), storage.loadProfile(accountKey(uid)), remote.fetch(uid),
      ]);
      ensureIdentity(uid, currentUid);
      const data = selectAccountProgress(
        guest ?? initial, { cache, remote: cloud, empty: initial }, choice, now(),
      );
      return { uid, data, choice };
    },
    async commitAccount(
      prepared: { uid: string; data: UserData; choice: GuestProgressChoice }, currentUid: () => string | null,
    ) {
      ensureIdentity(prepared.uid, currentUid);
      await storage.savePending?.(prepared);
      ensureIdentity(prepared.uid, currentUid);
      await storage.saveProfile(accountKey(prepared.uid), prepared.data);
      ensureIdentity(prepared.uid, currentUid);
      await remote.saveProfile(prepared.uid, prepared.data);
      ensureIdentity(prepared.uid, currentUid);
      await remote.saveProgress(prepared.uid, prepared.data);
      ensureIdentity(prepared.uid, currentUid);
      // The account now holds the guest's progress; the guest starts over, so
      // signing out shows a fresh guest and nothing is offered twice. Before
      // the pending record is cleared, so an interrupted commit repeats it.
      // Resetting, not saving, drops the guest's backup: it must not bring the
      // merged progress back to whoever uses the guest profile next.
      if (prepared.choice === "merge") await (storage.resetProfile ?? storage.saveProfile)("guest", initial);
      await storage.clearPending?.(prepared.uid);
      ensureIdentity(prepared.uid, currentUid);
      return prepared.data;
    },
    async loadGuest() {
      return (await storage.loadProfile("guest")) ?? initial;
    },
  };
}
