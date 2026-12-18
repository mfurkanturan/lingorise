import { classifyProfileFailure, ProfileFailure } from "../domain/sync/profileFailure";
import { compareProfileProgress, GuestProgressChoice, hasLearningProgress, selectAccountProgress, shouldOfferGuestMerge } from "../domain/sync/profileTransition";
import { AccountClosedError, RemoteStateUnknownError } from "../domain/sync/remoteSync";
import { UserData } from "../domain/models/user";
import { DEFAULT_USER_DATA } from "../domain/user/normalization";
import { AccountGateway } from "./ports";
import { createProfileCoordinator } from "./profileCoordinator";

export type ProfileSwitchStage = "loading" | "legacy" | "choice" | "ready" | "error";
type ProfileCoordinator = ReturnType<typeof createProfileCoordinator>;
type PreparedAccount = Parameters<ProfileCoordinator["commitAccount"]>[0];
export type ProgressComparison = ReturnType<typeof compareProfileProgress>;

export interface ProfileSwitchState {
  stage: ProfileSwitchStage;
  /** "guest" or "account:<uid>" once a profile is active. */
  profile: string;
  failure: ProfileFailure;
  comparison: ProgressComparison | null;
  hasAccount: boolean;
}

function reportTransitionError(error: unknown): ProfileFailure {
  const code = classifyProfileFailure(error);
  // Never log profile contents, account identifiers or credentials.
  console.warn(`Profile transition failed (${code})`);
  return code;
}

/** The switch's observable state. */
function createStateStore(initial: ProfileSwitchState) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    update(patch: Partial<ProfileSwitchState>) {
      state = { ...state, ...patch };
      listeners.forEach(listener => listener());
    },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

interface AccountRunContext {
  profiles: ProfileCoordinator;
  now(): Date;
  currentUid(): string | null;
  isStale(sequence: number, id: string | null): boolean;
  activate(profile: string, data: UserData): void;
  offerChoice(latest: ProgressComparison): void;
  lastComparison(): ProgressComparison | null;
}

/** The steps that open, merge into or recover a signed-in account's profile. */
function createAccountRuns(context: AccountRunContext) {
  const { profiles, currentUid, isStale, activate, offerChoice } = context;
  // Commits a prepared account profile and makes it the active one.
  async function finishAccount(id: string, prepared: PreparedAccount, sequence: number) {
    const data = await profiles.commitAccount(prepared, currentUid);
    if (!isStale(sequence, id)) activate(`account:${id}`, data);
  }

  async function activateAccount(id: string, choice: GuestProgressChoice, sequence: number) {
    let prepared = await profiles.prepareAccount(id, "account", currentUid);
    if (choice === "merge") {
      const guest = await profiles.loadGuest();
      if (isStale(sequence, id)) return;
      const latest = compareProfileProgress(guest, prepared.data, context.now());
      const shown = context.lastComparison();
      if (shown && JSON.stringify(latest) !== JSON.stringify(shown)) return offerChoice(latest);
      const data = selectAccountProgress(guest, cacheOnly(prepared.data), choice, context.now());
      prepared = { ...prepared, choice, data };
    }
    await finishAccount(id, prepared, sequence);
  }

  // Offline: open the account's copy on this device. Later uploads merge with the cloud.
  async function openCachedAccount(id: string, sequence: number, error: unknown) {
    const cached = await profiles.loadAccountCache(id);
    if (!(error instanceof RemoteStateUnknownError) || !cached) throw error;
    if (!isStale(sequence, id)) activate(`account:${id}`, cached);
  }

  async function inspectAccount(id: string, initial: boolean, sequence: number) {
    let pending: PreparedAccount | null;
    // An interrupted commit keeps its journal and finishes on the next online sign-in.
    try { pending = await profiles.resumePending(id, currentUid); }
    catch (error) { return openCachedAccount(id, sequence, error); }
    if (isStale(sequence, id)) return;
    if (pending) return finishAccount(id, pending, sequence);
    const [guest, cached] = await Promise.all([profiles.loadGuest(), profiles.loadAccountCache(id)]);
    if (isStale(sequence, id)) return;
    let account: PreparedAccount;
    try {
      account = await profiles.prepareAccount(id, "account", currentUid);
    } catch (error) {
      // Offline: open the account's copy on this device when no guest
      // progress waits for a decision. Later uploads merge with the cloud.
      const offline = error instanceof RemoteStateUnknownError && cached;
      if (!offline || shouldOfferGuestMerge(guest, mergeSession(initial, true), undefined, context.now())) throw error;
      if (!isStale(sequence, id)) activate(`account:${id}`, cached);
      return;
    }
    if (isStale(sequence, id)) return;
    if (shouldOfferGuestMerge(guest, mergeSession(initial, cached !== null), account.data, context.now())) {
      // An account without progress of its own has nothing to choose between.
      if (!hasLearningProgress(account.data)) return activateAccount(id, "merge", sequence);
      return offerChoice(compareProfileProgress(guest, account.data, context.now()));
    }
    await finishAccount(id, account, sequence);
  }

  return { activateAccount, inspectAccount };
}

export interface ProfileSwitchDependencies {
  account: Pick<AccountGateway, "current" | "subscribe">;
  profiles: ProfileCoordinator;
  progress: { beginProfileTransition(): Promise<void>; activateProfile(profile: string, data: UserData): void };
  signOut(): Promise<void>;
  /** Called when the account turns out to be deleted; signs it out. */
  closeAccount(uid: string): Promise<void>;
  now(): Date;
}

/** The account's own copy, when the cloud has nothing to add to it. */
const cacheOnly = (cache: UserData) => ({ cache, remote: { status: "absent" } as const, empty: DEFAULT_USER_DATA });
const mergeSession = (restoringSession: boolean, accountCached: boolean) => ({ restoringSession, accountCached });

/**
 * Picks the profile that matches the signed-in account and moves the learner
 * between guest and account profiles. Every auth event starts a new run;
 * a run stops as soon as a newer event or a different account supersedes it.
 */
export function createProfileSwitch(deps: ProfileSwitchDependencies) {
  const { profiles, progress } = deps;
  const store = createStateStore({ stage: "loading", profile: "", failure: "unknown", comparison: null, hasAccount: false });
  const update = store.update;
  let generation = 0;
  let firstEvent = true;
  let lastEvent: { uid: string | null; initial: boolean } = { uid: null, initial: true };
  let lastComparison: ProgressComparison | null = null;

  const currentUid = () => deps.account.current()?.uid ?? null;
  const isStale = (sequence: number, id: string | null) => generation !== sequence || currentUid() !== id;

  function activate(profile: string, data: UserData) {
    progress.activateProfile(profile, data);
    update({ profile, stage: "ready" });
  }

  const offerChoice = (latest: ProgressComparison) => { lastComparison = latest; update({ comparison: latest, stage: "choice" }); };

  const { activateAccount, inspectAccount } = createAccountRuns({
    profiles, now: deps.now, currentUid, isStale, activate, offerChoice, lastComparison: () => lastComparison,
  });

  async function inspect(id: string | null, initial: boolean, sequence: number) {
    await progress.beginProfileTransition();
    if (generation !== sequence) return;
    if (await profiles.readUnassignedLegacyProfile()) {
      if (generation === sequence) update({ stage: "legacy" });
      return;
    }
    if (id !== null) return inspectAccount(id, initial, sequence);
    const guest = await profiles.loadGuest();
    if (!isStale(sequence, null)) activate("guest", guest);
  }

  // Records a failed transition only while it is still the current one.
  function fail(sequence: number, error: unknown) {
    const failure = reportTransitionError(error);
    if (generation === sequence) update({ failure, stage: "error" });
  }

  async function attempt(sequence: number, work: () => Promise<void>) {
    // The account this run works for; a later auth event must not redirect its errors.
    const uid = lastEvent.uid;
    update({ stage: "loading" });
    try { await work(); }
    catch (error) {
      if (!(error instanceof AccountClosedError)) return fail(sequence, error);
      if (uid && generation === sequence) await deps.closeAccount(uid);
    }
  }
  const run = (sequence: number) => void attempt(sequence, () => inspect(lastEvent.uid, lastEvent.initial, sequence));

  return {
    getState: store.get,
    subscribe: store.subscribe,
    /** Follows auth changes until the returned function is called. */
    start() {
      return deps.account.subscribe(user => {
        const id = user?.uid ?? null;
        lastEvent = { uid: id, initial: firstEvent };
        firstEvent = false;
        // A comparison belongs to the transition that showed it.
        lastComparison = null;
        update({ hasAccount: id !== null });
        run(++generation);
      });
    },
    retry() { run(++generation); },
    chooseLegacy(importAsGuest: boolean) {
      const sequence = generation;
      return attempt(sequence, async () => {
        await profiles.resolveLegacyProfile(importAsGuest);
        await inspect(lastEvent.uid, lastEvent.initial, sequence);
      });
    },
    chooseAccount(choice: GuestProgressChoice) {
      const id = lastEvent.uid;
      const sequence = generation;
      return id ? attempt(sequence, () => activateAccount(id, choice, sequence)) : Promise.resolve();
    },
    /** Signs out; the auth event that follows opens the guest profile. */
    signOutToGuest: () => attempt(generation, deps.signOut),
  };
}
export type ProfileSwitch = ReturnType<typeof createProfileSwitch>;
