export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<unknown>;
  removeItem(key: string): Promise<unknown>;
}

/**
 * Goes up by one with every release that changes the stored profile format or
 * what normalisation makes of it. A profile is copied again only then, so its
 * backup is the record as it was before the latest such change.
 */
export const PROFILE_BACKUP_GENERATION = 1;
export const profileBackupKey = (profile: string) => `@lingterra_profile_backup_v1:${encodeURIComponent(profile)}`;

function parseObject(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    const isObject = value !== null && typeof value === "object" && !Array.isArray(value);
    return isObject ? value as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

/** What may be backed up and what may be restored: a stored profile carrying the XP every version has kept. */
function isProfileRecord(raw: string) {
  const xp = parseObject(raw)?.xp;
  return typeof xp === "number" && Number.isFinite(xp);
}

/** The backed-up record, when the backup is whole and holds a usable profile. */
function parseBackup(text: string | null): { generation: number; raw: string } | null {
  const value = text === null ? null : parseObject(text);
  if (!value) return null;
  const { generation, savedAt, raw } = value;
  if (typeof generation !== "number" || !Number.isInteger(generation)) return null;
  if (typeof savedAt !== "number" || !Number.isFinite(savedAt)) return null;
  return typeof raw === "string" && isProfileRecord(raw) ? { generation, raw } : null;
}

/**
 * Writes profile records and keeps one copy of each from before this build
 * first rewrote it, so a fix release can put a profile back after a bad
 * migration. Every operation on a profile runs after the previous one ended.
 */
export function createProfileRecords(
  storage: KeyValueStorage,
  now: () => number,
  profileKey: (profile: string) => string,
  generation = PROFILE_BACKUP_GENERATION,
) {
  const backedUp = new Set<string>();
  const queues = new Map<string, Promise<unknown>>();

  function serially<T>(profile: string, operation: () => Promise<T>): Promise<T> {
    const result = (queues.get(profile) ?? Promise.resolve()).catch(() => undefined).then(operation);
    queues.set(profile, result);
    const settle = () => { if (queues.get(profile) === result) queues.delete(profile); };
    result.then(settle, settle);
    return result;
  }

  async function backUp(profile: string) {
    if (parseBackup(await storage.getItem(profileBackupKey(profile)))?.generation === generation) return;
    const raw = await storage.getItem(profileKey(profile));
    // A damaged record is not worth a copy and must not replace a sound older one.
    if (raw === null || !isProfileRecord(raw)) return;
    await storage.setItem(profileBackupKey(profile), JSON.stringify({ generation, savedAt: now(), raw }));
  }

  async function dropBackup(profile: string) {
    backedUp.delete(profile);
    await storage.removeItem(profileBackupKey(profile));
  }

  return {
    /** Stops, writing nothing, when the record needs a copy that cannot be made. */
    write: (profile: string, record: string) => serially(profile, async () => {
      if (!backedUp.has(profile)) {
        await backUp(profile);
        backedUp.add(profile);
      }
      await storage.setItem(profileKey(profile), record);
    }),
    /** Starts a profile over: its backup goes first, so the data being wiped is never copied into it. */
    reset: (profile: string, record: string) => serially(profile, async () => {
      await dropBackup(profile);
      await storage.setItem(profileKey(profile), record);
    }),
    remove: (profile: string) => serially(profile, async () => {
      await dropBackup(profile);
      await storage.removeItem(profileKey(profile));
    }),
    /**
     * Puts the copy back as the stored record; false, touching nothing, when
     * there is no usable copy. For a fix release to call before the profile is
     * opened (before hydration), never while it is in use.
     */
    restore: (profile: string) => serially(profile, async () => {
      const backup = parseBackup(await storage.getItem(profileBackupKey(profile)));
      if (!backup) return false;
      // The restored record is checked against this generation again by the next write.
      backedUp.delete(profile);
      await storage.setItem(profileKey(profile), backup.raw);
      return true;
    }),
  };
}
