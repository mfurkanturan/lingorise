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
  // A check that cannot reach the account is not proof it was deleted: the upload just failed.
  const isDeleted = (uid: string) => deps.remote.fetch(uid).then(result => result.status === "deleted", () => false);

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

  // A change scheduled after `drain` saw nothing left but before this cleanup
  // ran would otherwise wait for the next change: start again for it.
  function start() {
    running = drain().finally(() => {
      running = null;
      if (latest) start();
    });
  }

  return {
    schedule(uid: string, data: UserData) {
      latest = { uid, data };
      wake?.();
      if (!running) start();
    },
    /**
     * Waits for the uploads under way, including one restarted for a change
     * that arrived as the last finished, but at most `timeoutMs` in all (they
     * never finish while offline).
     */
    async settle(timeoutMs: number) {
      const idle = async () => { while (running) await running; };
      if (running) await Promise.race([idle(), deps.clock.sleep(timeoutMs)]);
    },
  };
}
