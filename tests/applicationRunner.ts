import { runAccountRecoveryTests } from "./application/accountRecoveryTests";
import { runAccountScenarioTests } from "./application/accountScenarioTests";
import { runAccountTransitionTests } from "./application/accountTransitionTests";
import { runApplicationTests } from "./application/applicationTests";
import { assert, results } from "./support/assertions";
import { runLocalWritingTests } from "./application/localWritingTests";
import { runProfileCoordinatorTests } from "./application/profileCoordinatorTests";
import { runProfileBackupTests } from "./application/profileBackupTests";
import { runProfileStorageTests } from "./application/profileStorageTests";
import { runAtomicAnswerTests } from "./application/atomicAnswerTests";
import { runCatalogueLoaderTests } from "./application/catalogueLoaderTests";
import { runCatalogueOrderTests } from "./application/catalogueOrderTests";
import { runCloudChangeTests } from "./application/cloudChangeTests";
import { runCloudSyncRestartTests } from "./application/cloudSyncRestartTests";
import { runRefreshRaceTests } from "./application/refreshRaceTests";
import { runWriteQueueTests } from "./application/writeQueueTests";

async function main() {
  await runApplicationTests();
  await runLocalWritingTests();
  await runProfileCoordinatorTests();
  await runProfileStorageTests();
  await runProfileBackupTests();
  await runWriteQueueTests();
  await runRefreshRaceTests();
  await runCloudSyncRestartTests();
  await runAtomicAnswerTests();
  await runCloudChangeTests();
  await runCatalogueOrderTests();
  await runCatalogueLoaderTests();
  await runAccountTransitionTests();
  await runAccountRecoveryTests();
  await runAccountScenarioTests();
  const loaded = Object.keys(require.cache);
  assert(!loaded.some(file => /[\\/]src[\\/]infrastructure[\\/]|[\\/]node_modules[\\/](firebase|@firebase|@react-native-async-storage)[\\/]/.test(file)), "Domain/application tests execute without loading Firebase or AsyncStorage SDKs");
  const { passedCount, failedCount } = results();
  console.log(`Application tests: ${passedCount} passed, ${failedCount} failed`);
  process.exitCode = failedCount ? 1 : 0;
}
let finished = false;
// A test awaiting a promise that never settles lets Node exit early with code 0: report it as a failure.
process.on("beforeExit", () => {
  if (finished) return;
  console.error("Application tests stopped before finishing: a test waits on a promise that never settles");
  process.exitCode = 1;
});
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { finished = true; });
