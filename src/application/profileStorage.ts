import { UserData } from "../domain/models/user";
import { normalizeUserData } from "../domain/user/normalization";
import { mergeUserData } from "../domain/sync/progressMerge";
import { createProfileRecords, KeyValueStorage } from "./profileBackup";

export const PROFILE_LEGACY_KEYS = ["@lingterra_user_data_v2", "@lingorise_user_data_v2", "@lingorise_user_data_v1"];
export const PROFILE_BACKUP_KEY = "@lingterra_profile_legacy_backup_v1";
export const PROFILE_DECISION_KEY = "@lingterra_profile_legacy_decision_v1";
const profileKey = (profile: string) => `@lingterra_profile_v1:${encodeURIComponent(profile)}`;

export function createProfileStorage(
  storage: KeyValueStorage, now: () => number, options: { backupGeneration?: number } = {},
) {
  const pendingKey = (uid: string) => `@lingterra_profile_pending_v1:${encodeURIComponent(uid)}`;
  const records = createProfileRecords(storage, now, profileKey, options.backupGeneration);
  const loadProfile = async (profile: string): Promise<UserData | null> => {
    const raw = await storage.getItem(profileKey(profile));
    return raw === null ? null : normalizeUserData(JSON.parse(raw), now);
  };
  // The stored record is copied before this build first rewrites it.
  const saveProfile = async (profile: string, data: UserData): Promise<void> => {
    await records.write(profile, JSON.stringify(data));
  };
  const backupLegacyProfile = async (): Promise<boolean> => {
    if (await storage.getItem(PROFILE_BACKUP_KEY) !== null) return true;
    for (const key of PROFILE_LEGACY_KEYS) {
      const raw = await storage.getItem(key);
      if (raw !== null) { await storage.setItem(PROFILE_BACKUP_KEY, raw); return true; }
    }
    return false;
  };
  const readUnassignedLegacyProfile = async (): Promise<UserData | null> => {
    if (await storage.getItem(PROFILE_DECISION_KEY)) return null;
    if (!await backupLegacyProfile()) return null;
    const raw = await storage.getItem(PROFILE_BACKUP_KEY);
    return raw === null ? null : normalizeUserData(JSON.parse(raw), now);
  };
  return {
    loadProfile, saveProfile, backupLegacyProfile, readUnassignedLegacyProfile,
    async loadPending(uid: string): Promise<{ uid: string; data: UserData; choice: "merge" | "account" } | null> {
      const raw = await storage.getItem(pendingKey(uid));
      if (raw === null) return null;
      const value = JSON.parse(raw);
      if (value.uid !== uid || (value.choice !== "merge" && value.choice !== "account") || !value.data || typeof value.data !== "object") throw new Error("Invalid pending profile transition");
      return { uid, data: normalizeUserData(value.data, now), choice: value.choice };
    },
    async savePending(pending: { uid: string; data: UserData; choice: "merge" | "account" }) { await storage.setItem(pendingKey(pending.uid), JSON.stringify(pending)); },
    async clearPending(uid: string) { await storage.removeItem(pendingKey(uid)); },
    removeProfile: records.remove,
    /** Starts a profile over: its backup goes first, so the data being wiped is never copied into it. */
    async resetProfile(profile: string, data: UserData) { await records.reset(profile, JSON.stringify(data)); },
    restoreProfileBackup: records.restore,
    async resolveLegacyProfile(importAsGuest: boolean) {
      const legacy = await readUnassignedLegacyProfile();
      if (importAsGuest && legacy) {
        const current = await loadProfile("guest");
        await saveProfile("guest", current
          ? { ...mergeUserData(legacy, current, new Date(now())), activeSession: current.activeSession ?? null }
          : legacy);
      }
      await storage.setItem(PROFILE_DECISION_KEY, importAsGuest ? "guest" : "preserved");
    },
  };
}
