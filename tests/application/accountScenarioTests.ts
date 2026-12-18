import { RecentSignInRequiredError } from "../../src/application/account";
import { AccountWorld } from "../support/accountWorld";
import { assert } from "../support/assertions";

/**
 * The guest/account specification (S1–S24). Each scenario runs in a fresh
 * simulated world and fails on any invariant violation or failed expectation.
 *
 * KNOWN_GAPS lists scenarios the current code does not meet yet. A gap must
 * fail; once it passes, the runner says so and it has to be removed here.
 */
const KNOWN_GAPS = new Set<string>([]);

type Scenario = { id: string; title: string; run(world: AccountWorld, expect: (ok: boolean, what: string) => void): Promise<void> };

const SCENARIOS: Scenario[] = [
  { id: "S1", title: "A guest's progress survives going offline and restarting", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    phone.answer(5);
    phone.goOffline();
    phone.answer(3);
    await world.settle();
    await phone.restart();
    expect(phone.view().solvedQuestionIds.length === 8, "all 8 guest words are back after the restart");
  } },
  { id: "S2", title: "Reinstalling as a guest starts empty", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    phone.answer(2);
    const reinstalled = world.device("reinstalled-phone");
    await world.settle();
    expect(reinstalled.view().solvedQuestionIds.length === 0, "a new install has no guest progress");
  } },
  { id: "S3", title: "A new account takes the guest's progress and the guest starts over", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    phone.answer(5);
    await phone.register("u1");
    expect(phone.stage() === "ready" && phone.view().solvedQuestionIds.length === 5, "the new account opens with the guest's 5 words, without a question");
    await phone.signOut();
    expect(phone.view().solvedQuestionIds.length === 0, "after signing out the guest is empty");
    await world.converge();
  } },
  { id: "S4", title: "Merging into an existing account adds the guest's words and XP", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    await phone.register("u1");
    phone.answer(4);
    await phone.signOut();
    phone.answer(3);
    await phone.signIn("u1");
    expect(phone.stage() === "choice", "signing in to an account with progress asks first");
    await phone.choose("merge");
    expect(phone.view().solvedQuestionIds.length === 7, "the account has all 7 words");
    expect(phone.view().xp === world.xp("account:u1"), `XP is the sum (${phone.view().xp} vs ${world.xp("account:u1")})`);
    await world.converge();
  } },
  { id: "S5", title: "Forgot to sign in: only the missing words are added, all XP is kept", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    await phone.register("u1");
    const shared = world.freshQuestion();
    phone.answerWord(shared);
    phone.answer(3);
    await phone.signOut();
    phone.answerWord(shared);
    phone.answer(2);
    await phone.signIn("u1");
    await phone.choose("merge");
    expect(phone.view().solvedQuestionIds.length === 6, "the shared word is counted once (6 words)");
    expect(phone.view().xp === world.xp("account:u1"), "XP earned as a guest is not lost");
    await world.converge();
  } },
  { id: "S6", title: "Importing the same guest twice counts it once", async run(world) {
    const phone = world.device("phone");
    await world.settle();
    await phone.register("u1");
    phone.answer(2);
    await phone.signOut();
    phone.answer(3);
    await phone.signIn("u1");
    await phone.choose("merge");
    await phone.signOut();
    await phone.signIn("u1");
    if (phone.stage() === "choice") await phone.choose("merge");
    await world.converge();
  } },
  { id: "S7", title: "Declining, playing on as a guest and merging later adds only the guest's own XP", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    await phone.register("u1");
    phone.answer(2);
    await phone.signOut();
    phone.answer(2);
    await phone.signIn("u1");
    await phone.choose("account");
    expect(phone.view().solvedQuestionIds.length === 2, "declining keeps the account as it was");
    await phone.signOut();
    phone.answer(1);
    await phone.signIn("u1");
    expect(phone.stage() === "choice", "the question comes back for the guest's progress");
    await phone.choose("merge");
    await world.converge();
  } },
  { id: "S8", title: "Two guests on two phones both reach the same account", async run(world) {
    const phone = world.device("phone");
    const tablet = world.device("tablet");
    await world.settle();
    phone.answer(3);
    tablet.answer(4);
    await phone.register("u1");
    await tablet.signIn("u1");
    if (tablet.stage() === "choice") await tablet.choose("merge");
    await world.converge();
  } },
  { id: "S9", title: "A merge that loses the connection loses nothing and can be retried", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    await phone.register("u1");
    phone.answer(2);
    await phone.signOut();
    phone.answer(2);
    await phone.signIn("u1");
    phone.goOffline();
    await phone.choose("merge");
    expect(phone.stage() === "error", "the merge stops with an error while offline");
    phone.goOnline();
    await phone.retry();
    if (phone.stage() === "choice") await phone.choose("merge");
    expect(phone.stage() === "ready", "after retrying online the account opens");
    await world.converge();
  } },
  { id: "S10", title: "Signing out after an import shows a fresh guest; signing in again asks nothing", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    phone.answer(3);
    await phone.register("u1");
    phone.answer(2);
    await phone.signOut();
    expect(phone.view().solvedQuestionIds.length === 0 && phone.view().xp === 0, "the guest is empty after the import");
    await phone.signIn("u1");
    expect(phone.stage() === "ready" && phone.view().solvedQuestionIds.length === 5, "signing in again opens all 5 words without a question");
    await world.converge();
  } },
  { id: "S11", title: "Two accounts on one phone never mix", async run(world) {
    const phone = world.device("phone");
    await world.settle();
    phone.answer(2);
    await phone.register("a");
    phone.answer(1);
    await phone.signOut();
    phone.answer(2);
    await phone.register("b");
    phone.answer(1);
    await phone.signOut();
    await phone.signIn("a");
    await world.converge();
  } },
  { id: "S12", title: "A second account by mistake keeps the first one untouched", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    await phone.register("a");
    phone.answer(3);
    await phone.signOut();
    phone.answer(2);
    await phone.register("b");
    expect(phone.view().solvedQuestionIds.length === 2, "the mistaken account b took the guest's 2 words");
    await phone.signOut();
    await phone.signIn("a");
    if (phone.stage() === "choice") await phone.choose("account");
    expect(phone.view().solvedQuestionIds.length === 3, "account a still has its own 3 words");
    await world.converge();
  } },
  { id: "S13", title: "Two devices earning at the same time both count", async run(world) {
    const phone = world.device("phone");
    const tablet = world.device("tablet");
    await world.settle();
    await phone.register("u1");
    await tablet.signIn("u1");
    phone.answer(3);
    tablet.answer(3);
    await world.converge();
  } },
  { id: "S14", title: "A device offline for days catches up without overwriting the other", async run(world) {
    const phone = world.device("phone");
    const tablet = world.device("tablet");
    await world.settle();
    await phone.register("u1");
    await tablet.signIn("u1");
    tablet.goOffline();
    tablet.answer(5);
    world.advanceDays(3);
    phone.answer(3);
    await world.settle();
    await world.converge();
  } },
  { id: "S15", title: "A favourite removed on one device does not come back from another", async run(world, expect) {
    const phone = world.device("phone");
    const tablet = world.device("tablet");
    await world.settle();
    await phone.register("u1");
    await tablet.signIn("u1");
    phone.app.progress.getSnapshot().toggleFavoriteWord("w1");
    await world.settle();
    await tablet.restart();
    expect(tablet.view().favoriteWordIds.includes("w1"), "the favourite reaches the other device");
    world.advance(60_000);
    phone.app.progress.getSnapshot().toggleFavoriteWord("w1");
    await world.settle();
    world.advance(60_000);
    tablet.touch();
    await world.settle();
    await phone.restart();
    expect(!world.cloud.get("u1")!.favoriteWordIds.includes("w1") && !phone.view().favoriteWordIds.includes("w1"), "the removed favourite stays removed");
  } },
  { id: "S16", title: "A device with a stale setting does not undo a newer change", async run(world, expect) {
    const phone = world.device("phone");
    const tablet = world.device("tablet");
    await world.settle();
    await phone.register("u1");
    await tablet.signIn("u1");
    phone.app.progress.getSnapshot().setSoundEnabled(false);
    await world.settle();
    await tablet.restart();
    world.advance(60_000);
    tablet.app.progress.getSnapshot().setSoundEnabled(true);
    await world.settle();
    world.advance(60_000);
    phone.touch();
    await world.settle();
    await tablet.restart();
    expect(world.cloud.get("u1")!.soundEnabled === true && tablet.view().soundEnabled === true, "the later choice (sound on) wins");
  } },
  { id: "S17", title: "The most recently chosen level wins", async run(world, expect) {
    const phone = world.device("phone");
    const tablet = world.device("tablet");
    await world.settle();
    await phone.register("u1");
    await tablet.signIn("u1");
    phone.app.progress.getSnapshot().setLevel("B1");
    await world.settle();
    world.advance(60_000);
    tablet.app.progress.getSnapshot().setLevel("A2");
    await world.settle();
    await phone.restart();
    expect(phone.view().level === "A2", "the later level choice wins");
  } },
  { id: "S18", title: "Killing the app in the middle of a merge neither loses nor doubles anything", async run(world) {
    const phone = world.device("phone");
    await world.settle();
    await phone.register("u1");
    phone.answer(2);
    await phone.signOut();
    phone.answer(3);
    await phone.signIn("u1");
    const guest = phone.guestOwner();
    void phone.app.profileSwitch!.chooseAccount("merge");
    await phone.restart();
    if (phone.stage() === "choice") await phone.choose("merge");
    else phone.adoptImportIfVisible(guest, "u1");
    await world.converge();
  } },
  { id: "S19", title: "Signing out offline finishes and keeps the account's progress", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    await phone.register("u1");
    phone.goOffline();
    phone.answer(3);
    await world.settle();
    await phone.signOut();
    expect(phone.stage() === "ready" && phone.owner()?.startsWith("guest:") === true, "the guest opens while still offline");
    expect(phone.storage.get("account:u1")?.solvedQuestionIds.length === 3, "the account's offline words are on the device");
    phone.goOnline();
    await phone.signIn("u1");
    await world.converge();
  } },
  { id: "S20", title: "A stale sign-in stops deletion before anything is deleted", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    await phone.register("u1");
    phone.answer(2);
    await world.settle();
    world.advance(10 * 60_000);
    let error: unknown;
    try { await phone.app.deleteAccountProfile(); } catch (caught) { error = caught; }
    await world.settle();
    expect(error instanceof RecentSignInRequiredError, "deletion asks for a fresh sign-in");
    expect(world.cloud.has("u1") && phone.storage.has("account:u1") && phone.isReady(), "nothing was deleted and the account stays open");
  } },
  { id: "S21", title: "A partial deletion signs out and never uploads the account again", async run(world, expect) {
    const phone = world.device("phone");
    await world.settle();
    await phone.register("u1");
    phone.answer(2);
    await world.settle();
    phone.refuseCredentialDeletion = true;
    await phone.deleteAccount();
    expect(phone.account === null && !phone.storage.has("account:u1"), "the device signs out and forgets the account copy");
    phone.answer(1);
    phone.refuseCredentialDeletion = false;
    await phone.signIn("u1");
    expect(!world.credentials.has("u1") && phone.account === null, "signing in again finishes the deletion");
    await world.converge();
  } },
  { id: "S22", title: "An account deleted on one device does not come back from another", async run(world, expect) {
    const phone = world.device("phone");
    const tablet = world.device("tablet");
    await world.settle();
    await phone.register("u1");
    await tablet.signIn("u1");
    tablet.answer(2);
    await world.settle();
    await phone.deleteAccount();
    if (tablet.isReady()) tablet.answer(1);
    await world.settle();
    expect(tablet.account === null && tablet.owner()?.startsWith("guest:") === true, "the other device is signed out and opens the guest");
    expect(tablet.app.progress.getSnapshot().cloudSyncFailureNotice === "accountClosed", "the other device tells the learner why");
    await world.converge();
  } },
  { id: "S24", title: "XP written by an older app version never goes down", async run(world, expect) {
    world.credentials.set("u1", "secret");
    world.cloud.set("u1", { ...JSON.parse(JSON.stringify((await import("../../src/domain/user/normalization")).DEFAULT_USER_DATA)), xp: 500, onboardingCompleted: true });
    const phone = world.device("phone");
    await world.settle();
    await phone.signIn("u1");
    phone.answer(1);
    await world.settle();
    expect(phone.view().xp >= 500 && world.cloud.get("u1")!.xp >= 500, "the older 500 XP is kept");
  } },
];

/** A small seeded generator (mulberry32), so a failing run can be replayed from its seed. */
function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random steps on two devices; the same invariants must hold after every step and at the end. */
async function randomRun(seed: number, steps: number): Promise<string[]> {
  const random = seeded(seed);
  const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)];
  const world = new AccountWorld();
  const devices = [world.device("phone"), world.device("tablet")];
  const accounts: string[] = [];
  const log: string[] = [];
  await world.settle();
  for (let step = 0; step < steps; step++) {
    const device = pick(devices);
    const stage = device.stage();
    const roll = random();
    try {
      if (stage === "choice") { const choice = random() < 0.7 ? "merge" : "account"; log.push(`${device.name} ${choice}`); await device.choose(choice); }
      else if (stage === "error") { if (!device.online) device.goOnline(); log.push(`${device.name} retry`); await device.retry(); }
      else if (stage !== "ready") { await world.settle(); }
      else if (roll < 0.45) { const count = 1 + Math.floor(random() * 3); log.push(`${device.name} answer ${count}`); device.answer(count); await world.settle(10); }
      else if (roll < 0.55) { log.push(`${device.name} ${device.online ? "offline" : "online"}`); if (device.online) device.goOffline(); else device.goOnline(); }
      else if (roll < 0.7 && !device.account && device.online) {
        if (!accounts.length || random() < 0.2) { const uid = `u${accounts.length + 1}`; accounts.push(uid); log.push(`${device.name} register ${uid}`); await device.register(uid); }
        else { const uid = pick(accounts); log.push(`${device.name} sign in ${uid}`); await device.signIn(uid); }
      }
      else if (roll < 0.8 && device.account) { log.push(`${device.name} sign out`); await device.signOut(); }
      else if (roll < 0.9) { log.push(`${device.name} restart`); await device.restart(); }
      else { log.push("time +1h"); world.advance(60 * 60_000); }
    } catch (error) {
      world.violate(`step ${step} (${log[log.length - 1]}) threw ${(error as Error).message}`);
    }
    world.checkLocal();
    if (world.violations.length) break;
  }
  for (const device of devices) if (device.stage() === "choice") await device.choose("merge");
  if (!world.violations.length) await world.converge();
  const shown = process.env.ACCOUNT_SEED ? log : log.slice(-8);
  return world.violations.length ? [`seed ${seed}: ${world.violations[0]}`, `  after: ${shown.join(" | ")}`] : [];
}

export async function runAccountScenarioTests() {
  for (const scenario of SCENARIOS) {
    const world = new AccountWorld();
    const failed: string[] = [];
    try {
      await scenario.run(world, (ok, what) => { if (!ok) failed.push(what); });
    } catch (error) {
      failed.push(`threw ${(error as Error).message}`);
    }
    failed.push(...world.violations);
    reportScenario(scenario.id, scenario.title, failed);
  }
  const failures: string[] = [];
  // ACCOUNT_SEED=<n> replays one seed with its full step log.
  const seeds = process.env.ACCOUNT_SEED ? [Number(process.env.ACCOUNT_SEED)] : Array.from({ length: 50 }, (_, i) => i + 1);
  for (const seed of seeds) { if (failures.length) break; failures.push(...await randomRun(seed, 200)); }
  reportScenario("RANDOM", "Random two-device runs keep every invariant (50 seeds × 200 steps)", failures);
}

function reportScenario(id: string, title: string, failed: string[]) {
  if (KNOWN_GAPS.has(id)) {
    if (failed.length) console.log(`  ⏳ GAP ${id}: ${title} — ${failed.join("\n")}`);
    assert(failed.length > 0, `${id} is a known gap (remove it from KNOWN_GAPS once it passes)`);
    return;
  }
  assert(failed.length === 0, `${id}: ${title}${failed.length ? ` — ${failed.join("; ")}` : ""}`);
}
