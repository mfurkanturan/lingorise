import { MeaningMatchQuestion } from "../domain/models/content";
import { calculatePracticeAnswerXp, PracticeAnswer } from "../domain/practice/answer";

/** Answer XP arguments without the clock, which the application supplies. */
type AnswerXpArgs = [
  previous: Parameters<typeof calculatePracticeAnswerXp>[0],
  question: PracticeAnswer["question"],
  picked: PracticeAnswer["picked"],
  xpReward: PracticeAnswer["xpReward"],
  sessionMode?: PracticeAnswer["sessionMode"],
];
import { createAccountService, PartialAccountDeletionError } from "./account";
import { createQuestionCatalogue } from "./catalogue";
import { createContentQueries } from "./contentQueries";
import { createDataManagement } from "./dataManagement";
import { createLearningCatalogue } from "./learningCatalogue";
import { EMPTY_LESSON_CATALOGUE } from "./lessonCatalogue";
import { ApplicationDependencies } from "./ports";
import { createProgressController } from "./progressController";
import { createSessionBuilder } from "./sessionBuilder";
import { createSessionCommands } from "./sessionCommands";
import { createSessionResultRecorder } from "./sessionResults";
import { createSynchronization } from "./synchronization";
import { createProfileCoordinator } from "./profileCoordinator";
import { createProfileSwitch } from "./profileSwitch";
import { normalizeUserData } from "../domain/user/normalization";

export function createApplication(deps: ApplicationDependencies, bundled: MeaningMatchQuestion[], contentVersion: string) {
  const catalogue = createQuestionCatalogue(bundled, contentVersion);
  const account = createAccountService(deps.account, deps.remote, deps.telemetry, deps.clock);
  const synchronization = createSynchronization(deps.local, deps.remote, deps.clock, deps.telemetry);
  const sessions = createSessionBuilder(catalogue, deps.random);
  const learning = createLearningCatalogue(catalogue, deps.random);
  const progress = createProgressController(deps, catalogue, uid => void closeDeletedAccount(uid));
  const profiles = deps.local.loadProfile && deps.local.saveProfile && deps.local.backupLegacyProfile
    ? createProfileCoordinator({ loadProfile: deps.local.loadProfile, saveProfile: deps.local.saveProfile, backupLegacyProfile: deps.local.backupLegacyProfile,
      readUnassignedLegacyProfile: deps.local.readUnassignedLegacyProfile, resolveLegacyProfile: deps.local.resolveLegacyProfile,
      loadPending: deps.local.loadPending, savePending: deps.local.savePending, clearPending: deps.local.clearPending }, deps.remote, deps.clock.nowDate)
    : null;
  const signOutProfile = async () => {
    const current = account.current();
    const previous = progress.getSnapshot().userData;
    const previousOwner = progress.getManagedProfile();
    try { await progress.beginProfileTransition(); await account.logout(); }
    catch (error) {
      if (current && previousOwner === `account:${current.uid}` && account.current()?.uid === current.uid) progress.activateProfile(previousOwner, previous);
      throw error;
    }
  };
  // The account was deleted, maybe on another device: forget this device's copy
  // and sign out. Right after a fresh sign-in this also finishes a deletion whose
  // credential step had failed.
  async function closeDeletedAccount(uid: string) {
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
  const profileSwitch = profiles
    ? createProfileSwitch({ account: deps.account, profiles, progress, signOut: signOutProfile, closeAccount: closeDeletedAccount, now: deps.clock.nowDate })
    : null;
  const deleteAccountProfile = async () => {
    const current = account.current();
    const previous = progress.getSnapshot().userData;
    const previousOwner = progress.getManagedProfile();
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
      if (current && previousOwner === `account:${current.uid}` && account.current()?.uid === current.uid) progress.activateProfile(previousOwner, previous);
      throw error;
    }
  };
  const profileAwareLocal = {
    ...deps.local,
    load: async () => progress.getManagedProfile() ? progress.getSnapshot().userData : deps.local.load(),
    save: async (data: Parameters<typeof deps.local.save>[0]) => progress.getManagedProfile()
      ? progress.replaceManagedProfile(normalizeUserData(data, deps.clock.wallNow))
      : deps.local.save(data),
  };
  return {
    catalogue,
    writing: { getTask: (questionId: string) => deps.catalogue.getWritingTask?.(questionId) },
    lessons: deps.catalogue.getLessons?.() ?? EMPTY_LESSON_CATALOGUE,
    learning,
    sessions,
    sessionCommands: createSessionCommands(sessions, learning, deps.telemetry.track, deps.random),
    content: createContentQueries(catalogue, deps.clock, deps.random),
    progress,
    calculateAnswerXp: (...[previous, question, picked, xpReward, sessionMode]: AnswerXpArgs) =>
      calculatePracticeAnswerXp(previous, { question, picked, xpReward, sessionMode }, deps.clock.now()),
    createResultRecorder: () => createSessionResultRecorder(deps.telemetry.track, progress.getSnapshot().markLevelExamPassed, progress.getSnapshot().recordTopicAssessment),
    account,
    synchronization,
    profiles,
    profileSwitch,
    signOutProfile,
    deleteAccountProfile,
    reminders: deps.notifications,
    clock: deps.clock,
    random: deps.random,
    track: deps.telemetry.track,
    speechService: deps.speech,
    async loadCatalogue(level: Parameters<typeof deps.catalogue.load>[0]) {
      const result = await deps.catalogue.load(level);
      catalogue.setRuntimeQuestions(result.questions);
      return result;
    },
    data: {
      clearAllLocalData: () => progress.getManagedProfile() ? progress.clearManagedProfile() : synchronization.resetLocal(),
      saveWritingAttempt: (attempt: { questionId: string; response: string; createdAt: number }) => {
        const owner = progress.getManagedProfile();
        if (owner && progress.getWritableProfile() !== owner) return Promise.resolve(false);
        return deps.local.saveWritingAttempt?.(attempt, owner ?? undefined) ?? Promise.resolve(false);
      },
      ...createDataManagement(profileAwareLocal, deps.backup, deps.clock),
    },
  };
}
export type Application = ReturnType<typeof createApplication>;
