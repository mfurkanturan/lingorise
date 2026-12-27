import { detectClockAnomaly } from "../domain/sync/clockAnomaly";
import { ActiveSessionState, UserData } from "../domain/models/user";
import { DEFAULT_USER_DATA } from "../domain/user/normalization";
import { createAnswerTransition, RecordedAnswer } from "./answerTransition";
import { createCloudSync } from "./cloudSync";
import { QuestionCatalogue } from "./catalogue";
import { ApplicationDependencies } from "./ports";
import { createProgressLearningActions } from "./progressLearningActions";
import { createProgressPreferenceActions } from "./progressPreferenceActions";
import { createProgressHydration } from "./progressHydration";
import { createProgressNotices } from "./progressNotices";
import { createProfileGate } from "./progressProfiles";
import { createProgressPersistence } from "./progressPersistence";
import { UpdateAndPersist } from "./progressActionTypes";
import { answersOpenQuestion } from "./sessionRestoration";

type ProfileGate = ReturnType<typeof createProfileGate>;
type HydrationHooks = Pick<
  Parameters<typeof createProgressHydration>[1],
  "rollDay" | "setUserData" | "setIsHydrated" | "noteCloudSyncOutcome"
>;

/** Records a suspicious jump between the device date and the last server date (signed-in users only). */
function reportClockAnomaly(deps: ApplicationDependencies, lastKnownServerDate?: string, todayFormatted?: string) {
  if (!deps.account.current()) return;
  const { isAnomalous, daysDifference } = detectClockAnomaly(lastKnownServerDate, todayFormatted);
  if (isAnomalous && lastKnownServerDate && todayFormatted && daysDifference !== null) {
    deps.telemetry.track("suspicious_date_jump", { deviceDate: todayFormatted, lastKnownServerDate, daysDifference });
  }
}

async function fetchRemoteUserData(deps: ApplicationDependencies, uid: string) {
  const result = await deps.remote.fetch(uid);
  return result.status === "found" ? result.data : null;
}

/** Loads progress on start-up and on refresh; a managed profile refreshes through its gate. */
function createProfileHydration(deps: ApplicationDependencies, profiles: ProfileGate, hooks: HydrationHooks) {
  const { initialize, refresh, reloadLocalOnly } = createProgressHydration(deps, {
    loadUserData: deps.local.load,
    saveUserData: deps.local.save,
    ...hooks,
    fetchUserData: (uid: string) => fetchRemoteUserData(deps, uid),
    checkServerDateAnomaly: (lastKnown?: string, today?: string) => reportClockAnomaly(deps, lastKnown, today),
  });
  const refreshActiveProfile = () => profiles.refresh(refresh);
  const reloadActiveProfile = async () => {
    if (!profiles.isManaged()) return reloadLocalOnly();
    return refreshActiveProfile();
  };
  let hydration: Promise<void> | null = null;
  function hydrate() {
    hydration ||= initialize();
    return hydration;
  }
  return { hydrate, refreshActiveProfile, reloadActiveProfile };
}

interface AnswerRecorderContext {
  canWrite(): boolean;
  getUserData(): UserData;
  updateAndPersist: UpdateAndPersist;
}

/** An answer from a running session, saved together with the session as it stands once answered. */
export interface SessionAnswer extends RecordedAnswer {
  session?: ActiveSessionState;
}

/**
 * Applies an answer, reports its telemetry, persists it and mirrors the word's
 * record to the cloud. Given the answered session, both are saved in one write,
 * and only if the session is still on that unanswered question. True once applied.
 */
function createAnswerRecorder(
  deps: ApplicationDependencies,
  catalogue: QuestionCatalogue,
  context: AnswerRecorderContext,
) {
  const track = deps.telemetry.track;
  const answerTransition = createAnswerTransition(catalogue, deps.clock, deps.random);
  return ({ session, ...answer }: SessionAnswer): boolean => {
    if (!context.canWrite()) return false;
    const { question } = answer;
    const previous = context.getUserData();
    if (session && !answersOpenQuestion(previous.activeSession, session, question.id)) return false;
    const transition = answerTransition(previous, answer);
    transition.events.forEach(event => track(event.name, event.params));
    const user = deps.account.current();
    const data = session ? { ...transition.data, activeSession: session } : transition.data;
    context.updateAndPersist(() => data);
    // Never queued behind local saves: like any Firestore write it waits while offline.
    if (user) {
      void deps.remote.saveLearningItem(user.uid, question, transition.data, transition.isCorrect).catch(() => {});
    }
    return true;
  };
}

/** Replaces the managed profile's progress and resolves once it is saved. */
function createManagedProfileReplacement(profiles: ProfileGate, updateAndPersist: UpdateAndPersist) {
  return async (data: UserData): Promise<boolean> => {
    if (!profiles.isManaged() || !profiles.canWrite()) return false;
    const counted = profiles.withCounterSource(data);
    updateAndPersist(() => counted);
    return profiles.settle();
  };
}

/** Badges unlocked after hydration, queued for their unlock celebration. */
function createBadgeQueue() {
  let queue: string[] = [];
  let known = DEFAULT_USER_DATA.unlockedBadges;
  return {
    get: () => queue,
    collect(unlocked: string[], isHydrated: boolean) {
      if (isHydrated) {
        const newlyUnlocked = unlocked.filter(id => !known.includes(id));
        if (newlyUnlocked.length) queue = [...queue, ...newlyUnlocked];
      }
      known = unlocked;
    },
    reset(unlocked: string[]) { known = unlocked; queue = []; },
    dismiss() { queue = queue.slice(1); },
  };
}

function noticeSnapshot(notices: ReturnType<typeof createProgressNotices>) {
  return {
    saveFailureNotice: notices.saveFailureNotice,
    clearSaveFailureNotice: notices.clearSaveFailureNotice,
    cloudSyncFailureNotice: notices.cloudSyncFailureNotice,
    clearCloudSyncFailureNotice: notices.clearCloudSyncFailureNotice,
  };
}

export function createProgressController(
  deps: ApplicationDependencies,
  catalogue: QuestionCatalogue,
  rollDay: HydrationHooks["rollDay"],
  onAccountClosed: (uid: string) => void = () => {},
) {
  const track = deps.telemetry.track;
  const listeners = new Set<() => void>();
  function emit() { snapshot = buildSnapshot(); listeners.forEach(listener => listener()); }
  const badges = createBadgeQueue();

  let isHydrated = false;
  function setIsHydrated(value: boolean | ((previous: boolean) => boolean)) {
    isHydrated = typeof value === 'function' ? value(isHydrated) : value;
    emit();
  }
  let userData: UserData = deps.initialProfile ?? DEFAULT_USER_DATA;
  function setUserData(value: UserData | ((previous: UserData) => UserData)) {
    userData = typeof value === 'function' ? value(userData) : value;
    badges.collect(userData.unlockedBadges, isHydrated);
    emit();
  }
  const notices = createProgressNotices(track, emit);
  const cloud = createCloudSync(deps, notices.noteCloudSyncOutcome, onAccountClosed);

  const profiles = createProfileGate(deps, {
    rollDay,
    getUserData: () => userData,
    load(data) {
      userData = data;
      badges.reset(data.unlockedBadges);
      isHydrated = true;
      emit();
    },
    emit,
    notices,
    settleCloud: () => cloud.settle(4000),
  });

  const updateAndPersist = createProgressPersistence(deps, {
    profiles, notices, cloud, state: { get: () => userData, set: setUserData },
  });
  const replaceManagedProfile = createManagedProfileReplacement(profiles, updateAndPersist);
  const { hydrate, refreshActiveProfile, reloadActiveProfile } = createProfileHydration(deps, profiles, {
    rollDay, setUserData, setIsHydrated, noteCloudSyncOutcome: notices.noteCloudSyncOutcome,
  });
  const recordAnswer = createAnswerRecorder(deps, catalogue, {
    canWrite: profiles.canWrite, getUserData: () => userData, updateAndPersist,
  });

  const dismissBadgeUnlock = () => { badges.dismiss(); emit(); };

  const learningActions = createProgressLearningActions(updateAndPersist, deps);
  const preferenceActions = createProgressPreferenceActions(updateAndPersist, deps, () => userData);

  function buildSnapshot() {
    return {
      isHydrated,
      profileTransition: profiles.isInTransition(),
      userData,
      refresh: refreshActiveProfile,
      reloadLocalOnly: reloadActiveProfile,
      ...learningActions,
      ...preferenceActions,
      recordAnswer,
      badgeUnlockQueue: badges.get(),
      dismissBadgeUnlock,
      ...noticeSnapshot(notices),
    };
  }

  let snapshot = buildSnapshot();
  return {
    hydrate,
    beginProfileTransition: profiles.beginTransition,
    activateProfile: profiles.activate,
    getManagedProfile: profiles.getManagedProfile,
    getWritableProfile: profiles.getWritableProfile,
    clearManagedProfile: profiles.clear,
    reportAccountClosed: notices.reportAccountClosed,
    replaceManagedProfile,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
export type ProgressController = ReturnType<typeof createProgressController>;

