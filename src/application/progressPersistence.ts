import { UserData } from "../domain/models/user";
import { changesSyncedFields } from "../domain/sync/progressMerge";
import { createCloudSync } from "./cloudSync";
import { ApplicationDependencies } from "./ports";
import { createProgressNotices } from "./progressNotices";
import { createProfileGate } from "./progressProfiles";

/**
 * Applies a progress update in memory and persists it: through the managed
 * profile's write queue when profiles are managed, otherwise straight to local
 * storage. A signed-in account's copy is then uploaded in the background.
 */
interface ProgressPersistenceParts {
  profiles: ReturnType<typeof createProfileGate>;
  notices: ReturnType<typeof createProgressNotices>;
  cloud: ReturnType<typeof createCloudSync>;
  state: { get(): UserData; set(next: UserData): void };
}

export function createProgressPersistence(deps: ApplicationDependencies, parts: ProgressPersistenceParts) {
  const { profiles, notices, cloud, state } = parts;
  // A failed save of an account change leaves the cloud behind. The next saved write, even a pick,
  // uploads it. Any save that recovers the queue (a transition's retry) resets it.
  let cloudBehind = false;
  return (updater: (previous: UserData) => UserData) => {
    if (!profiles.canWrite()) return;
    const previous = state.get();
    const next = updater(previous);
    const managedProfiles = profiles.isManaged();
    const activeProfile = profiles.getActiveProfile();
    if (managedProfiles && (!activeProfile || !deps.local.saveProfile)) {
      throw new Error("Managed profile storage is unavailable");
    }
    if (managedProfiles && activeProfile && deps.local.saveProfile) {
      const owner = activeProfile;
      const uid = owner.startsWith("account:") ? owner.slice("account:".length) : null;
      // A write that only moves on-device state (the open practice) is not uploaded. The profile
      // is uploaded only after the device has saved it: the cloud copy must not run ahead of the
      // device's own session, or a restart could offer an answered question again.
      const changesCloud = changesSyncedFields(previous, next);
      profiles.enqueueWrite(async () => {
        if (!profiles.hasFailedWrite()) cloudBehind = false;
        try {
          await deps.local.saveProfile!(owner, next);
        } catch (error) {
          if (uid && changesCloud) cloudBehind = true;
          throw error;
        }
        if (uid && (changesCloud || cloudBehind)) cloud.schedule(uid, next);
      });
      state.set(next);
      return;
    }
    deps.local.save(next).then(notices.noteSaveOutcome);
    const user = deps.account.current();
    if (user) cloud.schedule(user.uid, next);
    state.set(next);
  };
}
