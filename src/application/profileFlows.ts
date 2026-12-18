import { createAccountService, PartialAccountDeletionError } from "./account";
import { ApplicationDependencies } from "./ports";
import { ProgressController } from "./progressController";

/** What the account flows below work with. */
export interface ProfileFlowContext {
  deps: ApplicationDependencies;
  account: ReturnType<typeof createAccountService>;
  progress: ProgressController;
}

/** Who was signed in and which profile was open when a flow started. */
function captureOwner({ account, progress }: ProfileFlowContext) {
  return {
    current: account.current(),
    previous: progress.getSnapshot().userData,
    previousOwner: progress.getManagedProfile(),
  };
}

/** Reopens the account's profile after a failed flow, if that account is still the one signed in. */
function reopenIfStillSignedIn({ account, progress }: ProfileFlowContext, owner: ReturnType<typeof captureOwner>) {
  const { current, previous, previousOwner } = owner;
  if (current && previousOwner === `account:${current.uid}` && account.current()?.uid === current.uid) {
    progress.activateProfile(previousOwner, previous);
  }
}

export function createSignOutProfile(context: ProfileFlowContext) {
  const { account, progress } = context;
  return async () => {
    const owner = captureOwner(context);
    try { await progress.beginProfileTransition(); await account.logout(); }
    catch (error) {
      reopenIfStillSignedIn(context, owner);
      throw error;
    }
  };
}

/**
 * The account was deleted, maybe on another device: forget this device's copy
 * and sign out. Right after a fresh sign-in this also finishes a deletion whose
 * credential step had failed.
 */
export async function closeDeletedAccount({ deps, account, progress }: ProfileFlowContext, uid: string) {
  if (account.current()?.uid !== uid) return;
  progress.reportAccountClosed();
  await progress.beginProfileTransition();
  await deps.local.removeProfile?.(`account:${uid}`);
  await deps.local.clearWritingAttempts?.(`account:${uid}`);
  await deps.local.clearPending?.(uid);
  // An interrupted deletion may have left cloud data behind its marker: finish
  // it first, and keep the credential until it is gone so the next sign-in retries.
  try { await deps.remote.delete(uid); await deps.account.deleteCredential(uid); } catch { await account.logout(); }
}

export function createDeleteAccountProfile(context: ProfileFlowContext) {
  const { deps, account, progress } = context;
  return async () => {
    const owner = captureOwner(context);
    const { current } = owner;
    const forgetLocalCopy = async () => {
      if (!current) return;
      await deps.local.removeProfile?.(`account:${current.uid}`);
      await deps.local.clearWritingAttempts?.(`account:${current.uid}`);
    };
    try {
      await progress.beginProfileTransition();
      await account.deleteAccount();
      await forgetLocalCopy();
    }
    catch (error) {
      // The cloud data is already gone: never reopen the local copy, whose
      // next save would upload it again. Signing out shows the guest profile.
      if (error instanceof PartialAccountDeletionError) {
        await forgetLocalCopy();
        await account.logout();
        throw error;
      }
      reopenIfStillSignedIn(context, owner);
      throw error;
    }
  };
}
