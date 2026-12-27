import { createCatalogueLoader } from "../../src/application/catalogueLoader";
import { CatalogueResult } from "../../src/application/ports";
import { LevelCode } from "../../src/domain/models/content";
import { assert } from "../support/assertions";
import { allQuestions } from "../support/bundledCatalogue";

const turn = () => new Promise<void>(resolve => { setImmediate(resolve); });
const settle = async () => { for (let count = 0; count < 10; count++) await turn(); };
const result = (version: string, source: CatalogueResult["source"]): CatalogueResult =>
  ({ questions: [allQuestions[0]], version, source });

/** A disk and a network the test steers; the disk outlives a loader, as the cache outlives a launch. */
function world() {
  const disk = new Map<LevelCode, CatalogueResult>();
  const calls = { remote: 0, read: 0 };
  const control = {
    hold: false, remoteFails: false, readFails: false, writeFails: false,
    empty: false,
    pending: [] as (() => void)[], heldReads: [] as (() => void)[], holdRead: false,
  };
  const loader = () => createCatalogueLoader({
    async remote(level) {
      calls.remote++;
      if (control.hold) await new Promise<void>(resolve => { control.pending.push(resolve); });
      if (control.remoteFails) throw new Error("offline");
      return control.empty ? null : result(`remote-${level}`, "remote");
    },
    async readCache(level) {
      calls.read++;
      if (control.holdRead) await new Promise<void>(resolve => { control.heldReads.push(resolve); });
      if (control.readFails) throw new Error("malformed cache");
      return disk.get(level) ?? null;
    },
    async writeCache(level, value) {
      if (control.writeFails) throw new Error("disk full");
      disk.set(level, value);
    },
    bundled: level => result(`bundle-${level}`, "bundled"),
  });
  return { disk, calls, control, loader };
}

async function runLaunchTests() {
  const { disk, calls, control, loader } = world();
  control.hold = true;
  const load = loader();
  const opened = await Promise.race([load("A1"), settle().then(() => null)]);
  assert(opened?.source === "bundled", "A launch with no cache opens on the bundle without waiting for the network");
  control.pending.forEach(release => release());
  await settle();
  assert(disk.get("A1")?.version === "remote-A1", "The published catalogue is written to the cache in the background");
  await load("A2");
  assert((await load("A1")).source === "bundled", "A level loaded again in the same run keeps its first result");
  assert(calls.remote === 2, "A level fetched successfully is not fetched again in the same run");
  const next = await loader()("A1");
  assert(next.source === "cache" && next.version === "remote-A1", "The next launch opens on the cached catalogue");
}

async function runRetryTests() {
  const { disk, calls, control, loader } = world();
  disk.set("A1", result("old-cache", "remote"));
  const load = loader();
  control.writeFails = true;
  await load("A1");
  await settle();
  assert(disk.get("A1")?.version === "old-cache", "A failed cache write keeps the sound cache");
  control.writeFails = false;
  control.remoteFails = true;
  await load("A1");
  await settle();
  assert(calls.remote === 2, "A failed cache write is retried on the next load");
  control.remoteFails = false;
  await load("A1");
  await settle();
  assert(calls.remote === 3 && disk.get("A1")?.version === "remote-A1", "A failed fetch is retried on the next load");
  control.empty = true;
  const empty = loader();
  await empty("B1");
  await settle();
  await empty("B1");
  await settle();
  assert(calls.remote === 4, "A fetch that finds no published level is not repeated in the same run");
}

async function runLocalReadTests() {
  const { calls, control, loader } = world();
  const load = loader();
  control.holdRead = true;
  const first = load("A1");
  const second = load("A1");
  await settle();
  control.heldReads.forEach(release => release());
  const [a, b] = await Promise.all([first, second]);
  assert(calls.read === 1 && a === b, "Two loads of a level while its cache is read share one read and one result");
  assert(a.source === "bundled", "The background fetch starts only after the level's cache was read");
  control.holdRead = false;
  control.readFails = true;
  assert((await load("A2")).source === "bundled", "An unreadable cache opens on the bundle");
  await settle();
  assert(calls.remote === 2, "An unreadable cache still starts the background fetch");
  control.hold = true;
  const fresh = loader();
  await fresh("B1");
  await fresh("B1");
  assert(calls.remote === 3, "A level whose fetch is still running is not fetched twice");
  control.pending.forEach(release => release());
}

async function runLevelTests() {
  const { disk, control, loader } = world();
  control.hold = true;
  const load = loader();
  const opened = [(await load("A1")).version, (await load("A2")).version];
  assert(opened.join() === "bundle-A1,bundle-A2", "Each level opens on its own bundle");
  control.pending.reverse().forEach(release => release());
  await settle();
  assert(disk.get("A1")?.version === "remote-A1" && disk.get("A2")?.version === "remote-A2",
    "Fetches answering in reverse order are each cached under their own level");
  const next = loader();
  const reopened = [(await next("A1")).version, (await next("A2")).version];
  assert(reopened.join() === "remote-A1,remote-A2", "The next launch reads each level's own cache");
  control.pending.forEach(release => release());
}

/** Catalogue loading never waits for the network, and a fetched catalogue applies only from the next launch. */
export async function runCatalogueLoaderTests() {
  let unhandled = 0;
  const count = () => { unhandled++; };
  process.on("unhandledRejection", count);
  await runLaunchTests();
  await runRetryTests();
  await runLocalReadTests();
  await runLevelTests();
  await settle();
  process.off("unhandledRejection", count);
  assert(unhandled === 0, "Background fetches leave no unhandled rejection");
}
