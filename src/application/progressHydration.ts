import { RolloverResult } from "../domain/gamification/dailyRollover";
import { UserData } from "../domain/models/user";
import { daysBetween } from "../domain/sync/clockAnomaly";
import { ApplicationDependencies } from "./ports";

interface ProgressHydrationHelpers {
  rollDay: (data: UserData) => RolloverResult;
  loadUserData: () => Promise<UserData>;
  saveUserData: (data: UserData) => Promise<boolean>;
  fetchUserData: (uid: string) => Promise<UserData | null>;
  setUserData: (value: UserData | ((previous: UserData) => UserData)) => void;
  setIsHydrated: (value: boolean | ((previous: boolean) => boolean)) => void;
  checkServerDateAnomaly: (lastKnownServerDate?: string, todayFormatted?: string) => void;
  noteCloudSyncOutcome: (succeeded: boolean) => void;
}

export function createProgressHydration(deps: ApplicationDependencies, helpers: ProgressHydrationHelpers) {
  const { loadUserData, saveUserData, fetchUserData, setUserData, setIsHydrated,
    checkServerDateAnomaly, noteCloudSyncOutcome } = helpers;
  async function initialize() {
    const loaded = await loadUserData();
    const { data: updated, isNewDay, todayFormatted, pendingReviewsAtOpen } = helpers.rollDay(loaded);

    checkServerDateAnomaly(loaded.lastKnownServerDate, todayFormatted);

    deps.telemetry.track("session_started", {
      daysSinceLastOpen: loaded.lastActiveDate
        ? daysBetween(loaded.lastActiveDate, todayFormatted)
        : null,
    });

    if (isNewDay) {
      deps.telemetry.track("daily_rollover_applied", {
        streakBefore: loaded.streak,
        streakAfter: updated.streak,
        pendingReviewsAtOpen,
      });
    }

    setUserData(updated);
    // Signed-in bootstrap owns the initial write, avoiding competing cold-start saves.
    if (!deps.account.current()) {
      await saveUserData(updated);
    }
    setIsHydrated(true);
  }

  const refresh = async () => {
    const loaded = await loadUserData();
    const { data: rolledUpdate, isNewDay, todayFormatted, pendingReviewsAtOpen } = helpers.rollDay(loaded);

    // The locally cached lastKnownServerDate is only ever written at sign-in
    // (AppBootstrap's onAuthStateChanged flow) or here. A long session between
    // sign-ins would otherwise check clock-manipulation against an
    // increasingly stale reference, so every refresh() re-anchors it against
    // Firestore's actual clock for signed-in users — cheap because refresh()
    // is already a deliberate, infrequent action (pull-to-refresh, sign-in).
    const user = deps.account.current();
    let lastKnownServerDate = loaded.lastKnownServerDate;
    if (user) {
      const remote = await fetchUserData(user.uid);
      if (remote?.lastKnownServerDate) {
        lastKnownServerDate = remote.lastKnownServerDate;
      }
    }

    checkServerDateAnomaly(lastKnownServerDate, todayFormatted);
    if (isNewDay) {
      deps.telemetry.track("daily_rollover_applied", {
        streakBefore: loaded.streak,
        streakAfter: rolledUpdate.streak,
        pendingReviewsAtOpen,
      });
    }
    const updated: UserData = { ...rolledUpdate, lastKnownServerDate };
    setUserData(updated);
    await saveUserData(updated);
    if (user) {
      try {
        await Promise.all([deps.remote.saveProfile(user.uid, updated), deps.remote.saveProgress(user.uid, updated)]);
        noteCloudSyncOutcome(true);
      } catch (error) {
        console.warn("Lingterra: Firebase sync failed during refresh; local data is safe", error);
        noteCloudSyncOutcome(false);
      }
    }
  };

  /** Local resets must never overwrite remote account progress. */
  const reloadLocalOnly = async () => {
    const loaded = await loadUserData();
    const { data: updated } = helpers.rollDay(loaded);
    setUserData(updated);
    await saveUserData(updated);
  };

  return { initialize, refresh, reloadLocalOnly };
}

