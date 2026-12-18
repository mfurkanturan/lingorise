import { UserData } from "../domain/models/user";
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
  return (updater: (previous: UserData) => UserData) => {
    if (!profiles.canWrite()) return;
    const next = updater(state.get());
    const managedProfiles = profiles.isManaged();
    const activeProfile = profiles.getActiveProfile();
    if (managedProfiles && (!activeProfile || !deps.local.saveProfile)) {
      throw new Error("Managed profile storage is unavailable");
    }
    if (managedProfiles && activeProfile && deps.local.saveProfile) {
      const owner = activeProfile;
      const uid = owner.startsWith("account:") ? owner.slice("account:".length) : null;
      profiles.enqueueWrite(async () => {
        await deps.local.saveProfile!(owner, next);
        notices.noteSaveOutcome(true);
        if (uid) cloud.schedule(uid, next);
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
