import { rolloverToToday } from "../domain/gamification/dailyRollover";
import { UserData } from "../domain/models/user";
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
import { createAccountService } from "./account";
import { createQuestionCatalogue } from "./catalogue";
import { createContentQueries } from "./contentQueries";
import { createDataManagement } from "./dataManagement";
import { createLearningCatalogue } from "./learningCatalogue";
import { prepareLessons, EMPTY_LESSON_CATALOGUE } from "./lessonCatalogue";
import { ApplicationDependencies } from "./ports";
import { createProgressController, ProgressController } from "./progressController";
import { closeDeletedAccount, createDeleteAccountProfile, createSignOutProfile } from "./profileFlows";
import { createSessionBuilder } from "./sessionBuilder";
import { createSessionCommands } from "./sessionCommands";
import { createSessionResultRecorder } from "./sessionResults";
import { createSynchronization } from "./synchronization";
import { createProfileCoordinator } from "./profileCoordinator";
import { createProfileSwitch } from "./profileSwitch";
import { normalizeUserData } from "../domain/user/normalization";

/** Guest and account profiles, when local storage keeps them apart. */
function createManagedProfiles(deps: ApplicationDependencies) {
  const local = deps.local;
  if (!(local.loadProfile && local.saveProfile && local.backupLegacyProfile)) return null;
  return createProfileCoordinator({
    loadProfile: local.loadProfile,
    saveProfile: local.saveProfile,
    backupLegacyProfile: local.backupLegacyProfile,
    readUnassignedLegacyProfile: local.readUnassignedLegacyProfile,
    resolveLegacyProfile: local.resolveLegacyProfile,
    loadPending: local.loadPending,
    savePending: local.savePending,
    clearPending: local.clearPending,
  }, deps.remote, deps.clock.nowDate);
}

/** Local storage as data management sees it: the open managed profile, when there is one. */
function createProfileAwareLocal(deps: ApplicationDependencies, progress: ProgressController) {
  return {
    ...deps.local,
    load: async () => progress.getManagedProfile() ? progress.getSnapshot().userData : deps.local.load(),
    save: async (data: Parameters<typeof deps.local.save>[0]) => progress.getManagedProfile()
      ? progress.replaceManagedProfile(normalizeUserData(data, deps.clock.wallNow))
      : deps.local.save(data),
  };
}

type WritingAttempt = { questionId: string; response: string; createdAt: number };

function createDataActions(
  deps: ApplicationDependencies,
  progress: ProgressController,
  synchronization: ReturnType<typeof createSynchronization>,
) {
  return {
    clearAllLocalData: () => progress.getManagedProfile()
      ? progress.clearManagedProfile()
      : synchronization.resetLocal(),
    saveWritingAttempt: (attempt: WritingAttempt) => {
      const owner = progress.getManagedProfile();
      if (owner && progress.getWritableProfile() !== owner) return Promise.resolve(false);
      return deps.local.saveWritingAttempt?.(attempt, owner ?? undefined) ?? Promise.resolve(false);
    },
    ...createDataManagement(createProfileAwareLocal(deps, progress), deps.backup, deps.clock),
  };
}

export function createApplication(
  deps: ApplicationDependencies,
  bundled: MeaningMatchQuestion[],
  contentVersion: string,
) {
  const catalogue = createQuestionCatalogue(bundled, contentVersion);
  const account = createAccountService(deps.account, deps.remote, deps.telemetry, deps.clock);
  const rollDay = (data: UserData) => rolloverToToday(
    data, deps.clock.nowDate(), catalogue.getAllQuestions(),
  );
  const synchronization = createSynchronization(deps, rollDay, catalogue);
  const sessions = createSessionBuilder(catalogue, deps.random, deps.clock);
  const learning = createLearningCatalogue(catalogue, deps.random);
  const progress = createProgressController(deps, catalogue, rollDay, uid => void closeAccount(uid));
  const profiles = createManagedProfiles(deps);
  const flows = { deps, account, progress };
  const signOutProfile = createSignOutProfile(flows);
  function closeAccount(uid: string) { return closeDeletedAccount(flows, uid); }
  const profileSwitch = profiles
    ? createProfileSwitch({
      account: deps.account, profiles, progress, signOut: signOutProfile, closeAccount, now: deps.clock.nowDate,
    })
    : null;
  const deleteAccountProfile = createDeleteAccountProfile(flows);
  return {
    catalogue,
    writing: { getTask: (questionId: string) => deps.catalogue.getWritingTask?.(questionId) },
    lessons: prepareLessons(deps.catalogue.getLessons?.() ?? EMPTY_LESSON_CATALOGUE),
    learning,
    sessions,
    sessionCommands: createSessionCommands(
      sessions, learning, deps.telemetry.track, () => progress.getSnapshot().userData.learningProgress,
    ),
    content: createContentQueries(catalogue, deps.clock, deps.random),
    progress,
    calculateAnswerXp: (...[previous, question, picked, xpReward, sessionMode]: AnswerXpArgs) =>
      calculatePracticeAnswerXp(previous, { question, picked, xpReward, sessionMode }, deps.clock.now()),
    createResultRecorder: () => createSessionResultRecorder(
      deps.telemetry.track,
      progress.getSnapshot().markLevelExamPassed,
      progress.getSnapshot().recordTopicAssessment,
    ),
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
    data: createDataActions(deps, progress, synchronization),
  };
}
export type Application = ReturnType<typeof createApplication>;
