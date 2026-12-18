/** Which notice to show; the presentation layer words it in the learner's language. */
export type ProgressNotice = "saveFailed" | "saveQueueFailed" | "cloudSyncFailed" | "accountClosed";

export interface ConsecutiveFailureReporterOptions {
  eventName: "local_save_failed" | "cloud_sync_failed";
  notice: ProgressNotice;
  track: (eventName: "local_save_failed" | "cloud_sync_failed", parameters: { consecutiveFailures: number }) => void;
  reportNotice: (notice: ProgressNotice) => void;
  threshold?: number;
}

export function createConsecutiveFailureReporter(options: ConsecutiveFailureReporterOptions) {
  const { eventName, notice, track, reportNotice, threshold = 2 } = options;
  let consecutiveFailures = 0;
  let noticeReported = false;

  return (succeeded: boolean) => {
    if (succeeded) {
      consecutiveFailures = 0;
      noticeReported = false;
      return;
    }

    consecutiveFailures += 1;
    track(eventName, { consecutiveFailures });
    if (consecutiveFailures >= threshold && !noticeReported) {
      noticeReported = true;
      reportNotice(notice);
    }
  };
}
