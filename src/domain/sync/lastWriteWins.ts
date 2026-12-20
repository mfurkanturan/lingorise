import { UserData } from "../models/user";

/**
 * Choices the learner can change back and forth on any device, where the
 * latest change must win: settings, and each word's favourite mark (a union
 * would bring back a word unfavourited on another device). Each change is
 * stamped; without stamps (older data) the previous rules apply: the remote
 * setting wins and favourites are unioned.
 */
export const TIMED_SETTINGS = [
  "locale", "meaningLanguage", "dailyGoalMinutes", "practiceSessionSize", "reminderHour", "notificationsEnabled",
  "soundEnabled", "reduceMotion", "avatarId", "displayName",
] as const satisfies ReadonlyArray<keyof UserData>;

type TimedSettings = Pick<UserData, (typeof TIMED_SETTINGS)[number]>;

/** `next` with every setting that differs from `previous` stamped as changed `at`. */
export function stampSettingChanges(previous: UserData, next: UserData, at: number): UserData {
  const changed = TIMED_SETTINGS.filter(key => previous[key] !== next[key]);
  if (!changed.length) return next;
  const stamps = Object.fromEntries(changed.map(key => [key, at]));
  return { ...next, settingsChangedAt: { ...next.settingsChangedAt, ...stamps } };
}

export function mergeSettings(local: UserData, remote: UserData): TimedSettings & Pick<UserData, "settingsChangedAt"> {
  const settings: Record<string, unknown> = {};
  const changedAt: Record<string, number> = { ...remote.settingsChangedAt };
  for (const key of TIMED_SETTINGS) {
    const localAt = local.settingsChangedAt?.[key];
    const remoteAt = remote.settingsChangedAt?.[key];
    const useLocal = localAt !== undefined && (remoteAt === undefined || localAt > remoteAt);
    settings[key] = useLocal ? local[key] : remote[key];
    if (useLocal) changedAt[key] = localAt;
  }
  return { ...(settings as TimedSettings), settingsChangedAt: changedAt };
}

/** Marks or unmarks a favourite, stamped `at`. */
export function toggleFavorite(data: UserData, wordId: string, at: number): Pick<UserData, "favoriteWordIds" | "favoritesChangedAt"> {
  const favoriteWordIds = data.favoriteWordIds.includes(wordId)
    ? data.favoriteWordIds.filter(id => id !== wordId)
    : [...data.favoriteWordIds, wordId];
  return { favoriteWordIds, favoritesChangedAt: { ...data.favoritesChangedAt, [wordId]: at } };
}

/** Untimed favourites are unioned; timed ones follow the newer side. */
function isFavoriteAfterMerge(local: UserData, remote: UserData, id: string): boolean {
  const localAt = local.favoritesChangedAt?.[id];
  const remoteAt = remote.favoritesChangedAt?.[id];
  if (localAt === undefined && remoteAt === undefined) {
    return local.favoriteWordIds.includes(id) || remote.favoriteWordIds.includes(id);
  }
  return ((localAt ?? -1) >= (remoteAt ?? -1) ? local : remote).favoriteWordIds.includes(id);
}

export function mergeFavorites(local: UserData, remote: UserData): Pick<UserData, "favoriteWordIds" | "favoritesChangedAt"> {
  const ids = new Set([
    ...local.favoriteWordIds, ...remote.favoriteWordIds,
    ...Object.keys(local.favoritesChangedAt ?? {}), ...Object.keys(remote.favoritesChangedAt ?? {}),
  ]);
  const favoriteWordIds: string[] = [];
  const favoritesChangedAt: Record<string, number> = {};
  for (const id of ids) {
    const localAt = local.favoritesChangedAt?.[id];
    const remoteAt = remote.favoritesChangedAt?.[id];
    if (isFavoriteAfterMerge(local, remote, id)) favoriteWordIds.push(id);
    if (localAt !== undefined || remoteAt !== undefined) favoritesChangedAt[id] = Math.max(localAt ?? 0, remoteAt ?? 0);
  }
  return { favoriteWordIds, favoritesChangedAt };
}
