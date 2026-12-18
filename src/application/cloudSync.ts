import { UserData } from "../domain/models/user";
import { classifyProfileFailure } from "../domain/sync/profileFailure";
import { ApplicationDependencies } from "./ports";

/**
 * Uploads the signed-in account's progress in the background, apart from the
 * local write queue. Firestore's `setDoc` does not reject while offline — it
 * waits for the server — so a cloud write must never hold up a local save.
 * Only the newest snapshot per account is kept: each upload is the full
 * profile, so an older one waiting behind it would add nothing.
 */
export function createCloudSync(
  deps: ApplicationDependencies,
  noteOutcome: (succeeded: boolean) => void,
  onAccountClosed: (uid: string) => void,
) {
  let latest: { uid: string; data: UserData } | null = null;
  let running: Promise<void> | null = null;
  const isDeleted = async (uid: string) => (await deps.remote.fetch(uid)).status === "deleted";

  // A failed upload is retried a few times, further apart each time; after
  // that the next change or sign-in uploads the profile again.
  const RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 600_000];
  let failures = 0;
  let wake: (() => void) | null = null;

  // A new change ends the wait: it is uploaded at once, in place of the failed one.
  async function retryLater(snapshot: { uid: string; data: UserData }) {
    if (failures >= RETRY_DELAYS_MS.length) { failures = 0; return; }
    const woken = new Promise<void>(resolve => { wake = resolve; });
    await Promise.race([deps.clock.sleep(RETRY_DELAYS_MS[failures++]), woken]);
    wake = null;
    latest ??= snapshot;
  }

  async function drain() {
    while (latest) {
      const snapshot = latest;
      const { uid, data } = snapshot;
      latest = null;
      // A snapshot of an account that is no longer signed in reaches the cloud
      // on that account's next sign-in, from its local copy.
      if (deps.account.current()?.uid !== uid) continue;
      try {
        const uploaded = await deps.remote.saveProfile(uid, data);
        await deps.remote.saveProgress(uid, uploaded ?? data);
        failures = 0;
        noteOutcome(true);
      } catch (error) {
        // A refused write may mean the account was deleted on another device.
        if (classifyProfileFailure(error) === "permission" && await isDeleted(uid)) {
          onAccountClosed(uid);
          continue;
        }
        console.warn("Lingterra: Firebase sync failed; local data is safe", error);
        noteOutcome(false);
        await retryLater(snapshot);
      }
    }
  }

  return {
    schedule(uid: string, data: UserData) {
      latest = { uid, data };
      wake?.();
      running ||= drain().finally(() => { running = null; });
    },
    /** Waits for the current upload, but at most `timeoutMs` (it never finishes while offline). */
    async settle(timeoutMs: number) {
      if (running) await Promise.race([running, deps.clock.sleep(timeoutMs)]);
    },
  };
}
