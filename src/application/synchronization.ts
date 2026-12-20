import { questsForDay, RolloverResult } from "../domain/gamification/dailyRollover";
import { UserData } from "../domain/models/user";
import { decideMergeAction, RemoteStateUnknownError } from "../domain/sync/remoteSync";
import { QuestionCatalogue } from "./catalogue";
import { ApplicationDependencies } from "./ports";

export function createSynchronization(
  deps: Pick<ApplicationDependencies, "local" | "remote" | "clock" | "telemetry">,
  rollDay: (data: UserData) => RolloverResult,
  { getAllQuestions }: Pick<QuestionCatalogue, "getAllQuestions">,
) {
  const { local, remote, clock, telemetry } = deps;
  async function mergeAndSync(userId: string, data: UserData) {
    const localDay = rollDay(data);
    const cloud = await remote.fetch(userId);
    const decision = decideMergeAction(cloud, localDay.data, clock.nowDate());
    if (decision.action === "unknown-remote-state") throw new RemoteStateUnknownError(decision.error);
    // When neither copy started today, only the merged history reveals the playable pool.
    const bothStale = localDay.isNewDay && cloud.status === "found" &&
      cloud.data.lastActiveDate < localDay.todayFormatted;
    const merged = bothStale
      ? { ...decision.data, dailyQuests: questsForDay(decision.data, getAllQuestions(), clock.now()).dailyQuests }
      : decision.data;
    await remote.saveProfile(userId, merged);
    await remote.saveProgress(userId, merged);
    return merged;
  }
  return {
    mergeAndSync,
    async signIn(userId: string) {
      const merged = await mergeAndSync(userId, await local.load());
      await local.save(merged);
      return merged;
    },
    async resetLocal() {
      const result = await local.clear();
      await telemetry.clear();
      return result;
    },
  };
}
