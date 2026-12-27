import { ConsecutiveFailureReporterOptions, createConsecutiveFailureReporter, ProgressNotice } from "./consecutiveFailureReporter";

/**
 * The learner-visible save and cloud-sync failure notices. Each one is only
 * raised after more than one failure in a row: a single failed write is often
 * a transient AsyncStorage or network hiccup and should not alarm anyone.
 */
export function createProgressNotices(track: ConsecutiveFailureReporterOptions["track"], onChange: () => void) {
  let saveFailureNotice: ProgressNotice | null = null;
  let cloudSyncFailureNotice: ProgressNotice | null = null;

  const setSaveFailureNotice = (value: ProgressNotice | null) => { saveFailureNotice = value; onChange(); };
  const setCloudSyncFailureNotice = (value: ProgressNotice | null) => { cloudSyncFailureNotice = value; onChange(); };

  const noteSaveOutcome = createConsecutiveFailureReporter({
    eventName: "local_save_failed",
    notice: "saveFailed",
    track,
    reportNotice: setSaveFailureNotice,
  });

  // Managed profile writes: the next write retries a failed one, so the learner
  // hears once per failure streak, from its first failure (every one is tracked).
  const noteQueuedSaveOutcome = createConsecutiveFailureReporter({
    eventName: "local_save_failed",
    notice: "saveQueueFailed",
    track,
    reportNotice: setSaveFailureNotice,
    threshold: 1,
  });

  // Cloud-sync failures were previously console-only (REL-QA-004 /
  // GLOBAL-QA-004): the learner had no way to know their progress hadn't
  // reached the cloud.
  const noteCloudSyncOutcome = createConsecutiveFailureReporter({
    eventName: "cloud_sync_failed",
    notice: "cloudSyncFailed",
    track,
    reportNotice: setCloudSyncFailureNotice,
  });

  return {
    get saveFailureNotice() { return saveFailureNotice; },
    get cloudSyncFailureNotice() { return cloudSyncFailureNotice; },
    setSaveFailureNotice,
    noteSaveOutcome,
    noteQueuedSaveOutcome,
    noteCloudSyncOutcome,
    clearSaveFailureNotice: () => setSaveFailureNotice(null),
    clearCloudSyncFailureNotice: () => setCloudSyncFailureNotice(null),
    /** The account this device had open was deleted elsewhere and has been signed out here. */
    reportAccountClosed: () => setCloudSyncFailureNotice("accountClosed"),
  };
}
