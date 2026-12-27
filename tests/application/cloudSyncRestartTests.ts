import { createCloudSync } from "../../src/application/cloudSync";
import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { assert } from "../support/assertions";
import { fixture } from "./applicationTests";

const turns = async (count: number) => { for (let turn = 0; turn < count; turn++) await Promise.resolve(); };
const settle = async () => { for (let turn = 0; turn < 10; turn++) await new Promise<void>(resolve => { setImmediate(resolve); }); };

/** A signed-in cloud sync whose uploads each wait until `land` lets the oldest one through. */
function heldUploads() {
  const { deps, state } = fixture();
  state.signedIn = true;
  const uploaded: number[] = [];
  const waiting: (() => void)[] = [];
  deps.remote.saveProfile = async () => undefined;
  deps.remote.saveProgress = async (_uid, data) => {
    await new Promise<void>(resolve => { waiting.push(resolve); });
    uploaded.push(data.xp);
  };
  const cloud = createCloudSync(deps, () => {}, () => {});
  const land = () => waiting.shift()?.();
  const schedule = (xp: number) => cloud.schedule("learner", { ...DEFAULT_USER_DATA, xp });
  return { deps, cloud, uploaded, land, schedule };
}

async function runTimeoutTests() {
  const { deps, cloud, land, schedule } = heldUploads();
  const timers: (() => void)[] = [];
  deps.clock.sleep = () => new Promise<void>(resolve => { timers.push(resolve); });
  schedule(10);
  await settle();
  land();
  await turns(1);
  schedule(20);
  let settled = false;
  const done = cloud.settle(4000).then(() => { settled = true; });
  await settle();
  timers.forEach(fire => fire());
  await done;
  assert(settled && timers.length === 1, "Settling gives up after one timeout while the restarted upload is still running");
}

/**
 * A change scheduled while the first upload is winding down, `delay` microtasks
 * after it lands, must still be uploaded, and settling must wait for it.
 */
async function uploadsAfter(delay: number) {
  const { cloud, uploaded, land, schedule } = heldUploads();
  schedule(10);
  await settle();
  land();
  await turns(delay);
  schedule(20);
  let settled = false;
  const done = cloud.settle(60_000).then(() => { settled = true; });
  await settle();
  const waited = !settled;
  land();
  await done;
  return { uploads: uploaded.join(), waited };
}

async function runRefusedCheckTests() {
  const { deps, state } = fixture();
  state.signedIn = true;
  const outcomes: boolean[] = [];
  let closed = false;
  let unhandled = 0;
  const onUnhandled = () => { unhandled++; };
  process.on("unhandledRejection", onUnhandled);
  deps.remote.saveProfile = async () => { throw Object.assign(new Error("refused"), { code: "permission-denied" }); };
  deps.remote.fetch = async () => { throw new Error("offline"); };
  createCloudSync(deps, outcome => { outcomes.push(outcome); }, () => { closed = true; }).schedule("learner", DEFAULT_USER_DATA);
  await settle();
  process.off("unhandledRejection", onUnhandled);
  assert(outcomes.join() === "false" && !closed && unhandled === 0,
    "A refused upload whose deletion check fails is a failed upload, not an unhandled error");
}

export async function runCloudSyncRestartTests() {
  const results: { uploads: string; waited: boolean }[] = [];
  for (let delay = 0; delay <= 12; delay++) results.push(await uploadsAfter(delay));
  assert(results.every(result => result.uploads === "10,20"),
    "A change scheduled as the previous upload finishes is still uploaded");
  assert(results.every(result => result.waited), "Settling waits for that upload too");
  await runTimeoutTests();
  await runRefusedCheckTests();
}
