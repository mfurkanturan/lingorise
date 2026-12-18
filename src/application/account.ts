import { AccountGateway, Clock, RemoteProgressRepository, TelemetryPort } from "./ports";

/** Firebase asks for a sign-in within the last five minutes before deleting a credential; keep a margin. */
export const RECENT_SIGN_IN_WINDOW_MS = 4 * 60 * 1000;

/** Deleting needs a fresh sign-in; raised before anything is deleted. */
export class RecentSignInRequiredError extends Error {
  readonly code = "auth/requires-recent-login";
  constructor() {
    super("Sign in again before deleting the account.");
    this.name = "RecentSignInRequiredError";
  }
}

export class PartialAccountDeletionError extends Error {
  constructor(public readonly cause: unknown) {
    super("Account data was deleted, but removing the authentication credential failed.");
    this.name = "PartialAccountDeletionError";
  }
}

export function createAccountService(
  account: AccountGateway,
  remote: RemoteProgressRepository,
  telemetry: TelemetryPort,
  clock: Clock,
) {
  return {
    current: account.current,
    subscribe: account.subscribe,
    register: account.register,
    login: account.login,
    logout: account.logout,
    resetPassword: account.resetPassword,
    sendVerificationEmail: account.sendVerificationEmail,
    updateDisplayName: account.updateDisplayName,
    async deleteAccount() {
      const user = account.current();
      if (!user) return;
      // Check first: once the cloud data is gone, a refused credential
      // deletion would leave a half-deleted account behind.
      const signedInAt = await account.lastSignInAt(user.uid);
      const signInIsStale = signedInAt === null || clock.wallNow() - signedInAt > RECENT_SIGN_IN_WINDOW_MS;
      if (signInIsStale) throw new RecentSignInRequiredError();
      await remote.delete(user.uid);
      try {
        await account.deleteCredential(user.uid);
      } catch (error) {
        telemetry.track("account_deletion_partial", { phase: "auth" });
        throw new PartialAccountDeletionError(error);
      }
    },
  };
}
