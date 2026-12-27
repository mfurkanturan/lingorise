import { buildActiveSession, restoreSession } from "../../src/application/sessionRestoration";
import { MeaningMatchQuestion } from "../../src/domain/models/content";
import { ActiveSessionState, UserData } from "../../src/domain/models/user";
import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { B1_WRITING_TASKS } from "../../src/content/b1WritingPilot";
import { answeredSnapshot, applyCheckedAnswer, CheckedAnswerApp, CheckedAnswerSession } from "../../src/state/checkedAnswer";
import { assert } from "../support/assertions";
import { allQuestions, CONTENT_VERSION } from "../support/bundledCatalogue";
import { fixture } from "./applicationTests";

type Mode = ActiveSessionState["sessionMode"];
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const settle = async () => { for (let turn = 0; turn < 10; turn++) await new Promise<void>(resolve => { setImmediate(resolve); }); };
const quality = { responseTimeMs: 2400, attemptNumber: 1 };

/** A signed-in learner whose profile on disk is `start`; every save is kept in `saves`. */
async function signedIn(start: UserData) {
  const world = fixture();
  const saves: UserData[] = [];
  world.deps.local.saveProfile = async (_owner, data) => { saves.push(clone(data)); };
  world.state.signedIn = true;
  await world.app.progress.beginProfileTransition();
  world.app.progress.activateProfile("account:learner", clone(start));
  return { ...world, saves };
}

const a1 = allQuestions.filter(q => q.level === "A1" && q.definitionEn);
/** Four shown choices with other A1 meanings as decoys; the answer is in a different place in each question. */
function shown(q: MeaningMatchQuestion, index: number) {
  const options = a1.slice(10 + index * 3, 13 + index * 3).map(other => other.meaning);
  options.splice(index + 1, 0, q.meaning);
  return { ...q, options };
}

/** A signed-in learner with a three-question session open on its first question. */
async function practice(sessionMode: Mode = "PRACTICE") {
  const world = await signedIn(DEFAULT_USER_DATA);
  const questions = a1.slice(0, 3).map(shown);
  const [question] = questions;
  const open = (change: Partial<Parameters<typeof buildActiveSession>[0]> = {}) => buildActiveSession({
    sessionId: "session-1", catalogVersion: CONTENT_VERSION, questions, currentIndex: 0, answers: [],
    sessionMode, startedAt: 1, pickedAnswer: null, submitted: false, ...change,
  });
  const record = { questionId: question.id, isCorrect: true, xpEarned: 10 };
  const answered = (change: Partial<Parameters<typeof buildActiveSession>[0]> = {}) =>
    open({ pickedAnswer: question.meaning, submitted: true, answers: [record], ...change });
  const actions = () => world.app.progress.getSnapshot();
  const answer = (session: ActiveSessionState, on: MeaningMatchQuestion = question) => actions().recordAnswer({
    question: on, picked: on.meaning, xpReward: 10, sessionMode, quality, session,
  });
  actions().setActiveSession(open());
  await settle();
  return { ...world, question, questions, open, answered, record, answer, actions };
}

type Practice = Awaited<ReturnType<typeof practice>>;
const attempts = (data: UserData | undefined, id: string) => data?.learningProgress[id]?.attempts ?? 0;
const count = (items: string[], name: string) => items.filter(item => item === name).length;

async function runAtomicTests() {
  const { app, saves, question, answered, answer } = await practice();
  const before = saves.length;
  const accepted = answer(answered());
  await settle();
  const disk = saves.at(-1);
  assert(accepted && saves.length - before === 1, "An answer and its session are saved in one write");
  assert(attempts(disk, question.id) === 1 && disk?.activeSession?.submitted === true &&
    disk.activeSession.answers.length === 1, "That write holds the attempt, the submitted state and the session's answer");
  const restored = restoreSession(disk!, app.sessionCatalogue).restored;
  assert(restored?.submitted === true && restored.answers.length === 1, "A restart there restores the question as answered");
}

async function runReplayTests() {
  const { state, actions, question, answered, answer } = await practice();
  answer(answered());
  const xp = actions().userData.xp;
  const replayed = answer(answered());
  const tapped = answer(answered());
  await settle();
  const answeredEvents = state.events.filter(event => event.name === "question_answered").length;
  assert(!replayed && !tapped && attempts(actions().userData, question.id) === 1 && actions().userData.xp === xp,
    "Replaying or double-tapping an answered question changes nothing");
  assert(count(state.calls, "remote.item") === 1 && answeredEvents === 1, "A replay reaches neither the cloud nor telemetry");
}

async function runRetryTests() {
  const { actions, question, open, record, answer } = await practice();
  answer(open({ pickedAnswer: question.meaning, submitted: true, answers: [record] }));
  actions().setActiveSession(open({ answers: [record] }));
  const again = answer(open({ pickedAnswer: question.meaning, submitted: true, answers: [record, record] }));
  assert(again && attempts(actions().userData, question.id) === 2, "A retry the session reopened is a second attempt");
}

async function runLateCheckTests() {
  const stored: [string, (run: Practice) => ActiveSessionState | null][] = [
    ["after the practice closed", () => null],
    ["from another session", run => run.open({ sessionId: "session-2" })],
    ["for a question the session has moved past", run => run.open({ currentIndex: 1 })],
    ["for a question other than the open one", run => ({ ...run.open(), questionIds: [run.questions[1].id] })],
  ];
  for (const [when, session] of stored) {
    const run = await practice();
    run.actions().setActiveSession(session(run));
    const refused = !run.answer(run.answered());
    assert(refused && JSON.stringify(run.actions().userData.activeSession) === JSON.stringify(session(run)),
      `A check ${when} is dropped and leaves the stored session as it was`);
  }
  const unnamed = await practice();
  unnamed.actions().setActiveSession({ ...unnamed.open(), sessionId: undefined });
  assert(!unnamed.answer({ ...unnamed.answered(), sessionId: undefined }), "A session without an id never matches");
}

async function runTransitionTests() {
  const { app, state, actions, question, answered, answer } = await practice();
  const transition = app.progress.beginProfileTransition();
  const refused = answer(answered());
  await transition;
  assert(!refused && attempts(actions().userData, question.id) === 0 && count(state.calls, "remote.item") === 0 &&
    !state.events.some(event => event.name === "question_answered"), "An answer during a profile switch is refused");
}

async function runModeTests(mode: Mode) {
  const { app, saves, question, questions, answered, answer } = await practice(mode);
  answer(answered());
  await settle();
  const { restored, questions: shownAgain } = restoreSession(saves.at(-1)!, app.sessionCatalogue);
  assert(restored?.sessionMode === mode && restored.submitted === true && restored.answers[0]?.xpEarned === 10,
    `${mode}: a restart keeps the answer, its score and the submitted state`);
  assert(shownAgain.length === questions.length && shownAgain.every((q, i) => q.options?.join() === questions[i].options.join()),
    `${mode}: a restart shows every question's choices in their first order`);
  const restarted = await signedIn(saves.at(-1)!);
  const again = restarted.app.progress.getSnapshot().recordAnswer({
    question, picked: question.meaning, xpReward: 10, sessionMode: mode, quality, session: answered(),
  });
  assert(!again && attempts(restarted.app.progress.getSnapshot().userData, question.id) === 1,
    `${mode}: after a restart the answer cannot be given again`);
}

async function runWritingOfferTests() {
  for (const status of ["offered", "open", "done"] as const) {
    const { app, saves, question, answered, answer } = await practice();
    answer(answered({ writingOffer: { questionId: question.id, status } }));
    await settle();
    const restored = restoreSession(saves.at(-1)!, app.sessionCatalogue).restored;
    assert(restored?.writingOffer?.status === status, `A ${status} writing offer survives a restart`);
  }
}

async function runLanguageTests() {
  const { app, saves, question, answered, answer } = await practice();
  answer(answered());
  await settle();
  const english = { ...saves.at(-1)!, meaningLanguage: "en" as const };
  const restored = restoreSession(english, app.sessionCatalogue).restored;
  assert(restored?.submitted === true && restored.pickedAnswer === question.definitionEn,
    "Restored in the other language, the answer is translated and stays submitted");
}

function runSnapshotTests() {
  const questions = a1.slice(0, 2).map(shown);
  const base = { sessionId: "s", catalogVersion: CONTENT_VERSION, questions, currentIndex: 0,
    sessionMode: "PRACTICE" as const, startedAt: 1, pickedAnswer: questions[0].meaning };
  const running = { ...base, active: true, answers: [], submitted: false, writingOffer: undefined };
  const record = { isCorrect: true, xpEarned: 10 };
  for (const offer of [undefined, { questionId: questions[0].id, status: "offered" as const }]) {
    // What the session hook mirrors once React has applied the answer.
    const answers = [{ questionId: questions[0].id, ...record }];
    const mirrored = buildActiveSession({ ...base, answers, submitted: true, writingOffer: offer });
    assert(JSON.stringify(answeredSnapshot(running, record, offer)) === JSON.stringify(mirrored),
      `The answered session matches the hook's mirror (${offer ? "with" : "without"} a writing offer)`);
  }
  assert(answeredSnapshot({ ...running, active: false }, record, undefined) === null,
    "No answered session once the practice stopped running");
}

function checkingSession(accepted: boolean) {
  const steps: string[] = [];
  const recorded: ActiveSessionState[] = [];
  const session: CheckedAnswerSession = {
    picked: "x", sessionMode: "PRACTICE", writingOffer: { questionId: "q", status: "open" },
    answeredSession: (record, offer) => ({ ...buildActiveSession({
      questions: [], currentIndex: 0, answers: [{ questionId: "q", ...record }], sessionMode: "PRACTICE", startedAt: 1,
    }), writingOffer: offer }),
    recordSessionStep: () => { steps.push("step"); },
    setWritingOffer: () => { steps.push("offer"); },
    setSubmitted: () => { steps.push("submitted"); },
  };
  const app: CheckedAnswerApp = {
    calculateAnswerXp: () => 7, getWritingTask: () => undefined,
    recordAnswer: answer => { recorded.push(answer.session); return accepted; },
  };
  return { steps, recorded, session, app };
}

function runCheckedAnswerTests() {
  const question = allQuestions[0];
  const check = { question, correctAnswer: question.meaning, xpReward: 10, quality, userData: clone(DEFAULT_USER_DATA) };
  const refused = checkingSession(false);
  assert(!applyCheckedAnswer(refused.app, refused.session, check) && refused.steps.length === 0,
    "A refused answer leaves the running session as it was");
  const taken = checkingSession(true);
  assert(applyCheckedAnswer(taken.app, taken.session, check) && taken.steps.join() === "step,submitted",
    "An accepted answer is added once and marked submitted");
  assert(taken.recorded[0]?.writingOffer?.status === "open", "An open writing offer is kept in the answered session");
  const task = Object.values(B1_WRITING_TASKS)[0];
  const b1 = allQuestions.find(q => q.id === task.questionId)!;
  const offering = checkingSession(true);
  offering.session.writingOffer = undefined;
  offering.app.getWritingTask = () => task;
  applyCheckedAnswer(offering.app, offering.session, { ...check, question: b1, correctAnswer: "x" });
  assert(offering.steps.join() === "step,offer,submitted" && offering.recorded[0]?.writingOffer?.status === "offered",
    "A correct answer that opens a writing offer saves the offer with it");
}

export async function runAtomicAnswerTests() {
  await runAtomicTests();
  await runReplayTests();
  await runRetryTests();
  await runLateCheckTests();
  await runTransitionTests();
  for (const mode of ["EXAM", "CHECKPOINT"] as const) await runModeTests(mode);
  await runWritingOfferTests();
  await runLanguageTests();
  runSnapshotTests();
  runCheckedAnswerTests();
}
