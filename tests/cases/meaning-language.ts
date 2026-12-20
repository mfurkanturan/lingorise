import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as ts from "typescript";
import { createQuestionCatalogue } from "../../src/application/catalogue";
import { englishLessons } from "../../src/application/lessonCatalogue";
import { createMeaningCatalogue } from "../../src/application/meaningCatalogue";
import { createSessionBuilder } from "../../src/application/sessionBuilder";
import { buildActiveSession, restoreSession } from "../../src/application/sessionRestoration";
import { B1_WRITING_TASKS } from "../../src/content/b1WritingPilot";
import { definitionsEn } from "../../src/content/definitions";
import { LESSON_CATALOGUE } from "../../src/content/lessonCatalogue";
import { calculateGardenProgress } from "../../src/domain/gamification/xp";
import { getCurriculumLessons, getCurriculumTopics, getCurriculumUnits } from "../../src/domain/learning/curriculum";
import { createLearningItem } from "../../src/domain/learning/mastery";
import { displayLocale } from "../../src/domain/models/locale";
import { dailyReminderMessages } from "../../src/domain/notifications/dailyReminders";
import { applyPracticeAnswer, calculatePracticeAnswerXp } from "../../src/domain/practice/answer";
import { randomizeDistractors } from "../../src/domain/practice/distractors";
import { presentQuestion, wordPair } from "../../src/domain/practice/questionForms";
import { questionLanguage } from "../../src/domain/practice/questionLanguage";
import { stampSettingChanges } from "../../src/domain/sync/lastWriteWins";
import { mergeUserData } from "../../src/domain/sync/progressMerge";
import { selectAccountProgress } from "../../src/domain/sync/profileTransition";
import { normalizeUserData } from "../../src/domain/user/normalization";
import { newProfile } from "../../src/domain/user/userDefaults";
import { getBadgeItems } from "../../src/features/home/components/badgeItems";
import { buildCollection } from "../../src/features/home/homeViewModelParts";
import { studyCopy } from "../../src/i18n/en";
import { formatPartOfSpeech } from "../../src/utils/formatters";
import { assert } from "../support/assertions";
import { allQuestions, CONTENT_VERSION } from "../support/bundledCatalogue";

const tr = newProfile("tr-TR");
const en = newProfile("fr-FR");
const now = new Date(2026, 11, 20, 12);
assert(tr.locale === "tr" && tr.meaningLanguage === "tr" && newProfile("TR_tr").locale === "tr" &&
  en.locale === "en" && en.meaningLanguage === "en", "Device language initializes both settings for new profiles");
assert(normalizeUserData({ locale: "en" }).meaningLanguage === "tr" &&
  normalizeUserData({ meaningLanguage: "de" as "en" }).meaningLanguage === "tr" &&
  normalizeUserData({ locale: "tr", meaningLanguage: "en" }).meaningLanguage === "en",
  "Legacy and invalid preferences retain Turkish, valid preferences survive normalization");
const guest = stampSettingChanges(tr, { ...tr, meaningLanguage: "en" }, 10);
const account = stampSettingChanges(en, { ...en, meaningLanguage: "tr" }, 5);
const merged = mergeUserData(guest, account, now);
assert(merged.locale === "en" && merged.meaningLanguage === "en" && merged.settingsChangedAt?.meaningLanguage === 10 &&
  mergeUserData(account, guest, now).meaningLanguage === "en", "The two languages merge independently by timestamp");
const source = { remote: { status: "absent" as const }, cache: account, empty: tr };
assert(selectAccountProgress(guest, source, "merge", now).meaningLanguage === "en" &&
  selectAccountProgress(guest, source, "account", now).meaningLanguage === "tr" &&
  selectAccountProgress(en, { ...source, cache: null }, "account", now).meaningLanguage === "en",
  "Guest merge uses timestamps, existing accounts keep their settings and new accounts inherit the guest language");

const catalogue = createQuestionCatalogue(allQuestions, CONTENT_VERSION);
const view = createMeaningCatalogue(catalogue)("en");
const random = () => 0.43;
const sessions = createSessionBuilder(catalogue, { next: random }, { now: () => now.getTime() });
assert(Object.keys(definitionsEn).length === 1105 && allQuestions.length === 1105 &&
  allQuestions.every(q => q.definitionEn?.trim() && definitionsEn[q.id] === q.definitionEn &&
    questionLanguage(q, "tr") === q && view.getQuestionById(q.id)?.meaning === q.definitionEn),
  "All 1105 bundled ids have a reviewed definition and Turkish presentation leaves them unchanged");

const strings = new Set<string>();
function collect(value: unknown) {
  if (typeof value === "string") strings.add(value);
  if (value && typeof value === "object") {
    for (const [field, child] of Object.entries(value)) if (field !== "tr") collect(child);
  }
}
const copy = studyCopy(displayLocale(guest), guest.meaningLanguage);
collect(copy);
collect(englishLessons(LESSON_CATALOGUE));
collect(B1_WRITING_TASKS);
collect(dailyReminderMessages(displayLocale(guest)));
collect(getBadgeItems(copy, ["badge_level_b1_complete"]));
for (const count of [0, 25, 70, 150, 300]) collect(calculateGardenProgress(count).stageNameEn);
for (const level of view.getLevelOrder()) {
  const items = view.getQuestionsByLevel(level);
  assert(view.isLevelReady(level) === catalogue.isLevelReady(level), "Language preserves readiness for " + level);
  collect(getCurriculumTopics(level).map(t => [t.titleEn, t.objectiveEn]));
  collect(getCurriculumLessons(level, items).map(t => t.titleEn));
  collect(getCurriculumUnits(level, items).map(t => t.titleEn));
  collect(buildCollection(items, items.map(q => q.id), items.length));
}
collect(view.getAllQuestions());
for (const q of view.allQuestions) collect(formatPartOfSpeech(q.partOfSpeech, "en"));
for (const repetitions of [0, 1, 2, 3]) {
  const item = { ...createLearningItem(), repetitions, attempts: repetitions, consecutiveWrongCount: repetitions === 3 ? 3 : 0 };
  const progress = Object.fromEntries(allQuestions.map(q => [q.id, item]));
  const questions = sessions.prepareQuestions(allQuestions, progress, false, "en");
  collect(questions);
  assert(questions.length === 1105 && questions.every((q, index) => {
    const original = allQuestions[index];
    const pair = wordPair(q);
    const valid = q.options?.length === 4 && new Set(q.options).size === 4 && q.options.includes(q.meaning);
    if (!valid || pair.word !== original.word || pair.meaning !== original.definitionEn || q.id !== original.id) return false;
    if (repetitions === 2) return q.mode === "FILL_BLANK" ? q.exampleTranslation === original.definitionEn :
      q.mode === "PICK_THE_WORD";
    if (repetitions === 1) return q.mode === "PICK_THE_WORD" && q.word === original.definitionEn;
    return q.mode === "MEANING_MATCH" && q.supported === (repetitions === 3);
  }), "English choices and identity across all words at recall stage " + repetitions);
  const q = questions[0];
  const answer = { question: q, picked: q.meaning, xpReward: q.xp };
  const after = applyPracticeAnswer(en, answer, { now: now.getTime(), random });
  assert(after.xp === calculatePracticeAnswerXp(en, answer, now.getTime()) && after.rewardedQuestionIds.includes(q.id),
    "English XP preview and applied reward agree at stage " + repetitions);
  const activeSession = buildActiveSession({ sessionMode: "PRACTICE", startedAt: 1, currentIndex: 0,
    pickedAnswer: q.meaning, questions, submitted: true, answers: [{ questionId: q.id, isCorrect: true, xpEarned: 10 }] });
  const restored = restoreSession(normalizeUserData({ ...en, activeSession }), catalogue, () => 0.9);
  assert(restored.questions.every((r, i) => r.prompt === questions[i].prompt && r.mode === questions[i].mode &&
    JSON.stringify(r.options) === JSON.stringify(questions[i].options)), "English restore preserves choices at " + repetitions);
  const switched = restoreSession({ ...tr, activeSession }, catalogue);
  assert(switched.restored?.submitted === true && switched.restored.pickedAnswer === switched.questions[0].meaning &&
    switched.restored.answers[0].xpEarned === 10 && wordPair(switched.questions[0]).meaning === allQuestions[0].meaning,
    "Changing back to Turkish retains submission, score and pick at " + repetitions);
}
const item = allQuestions[0];
const forward = sessions.prepareQuestions([item], {}, false, "tr");
for (const pick of [forward[0].meaning, forward[0].wrongOptions[0]]) {
  const activeSession = buildActiveSession({ sessionMode: "EXAM", startedAt: 1, currentIndex: 0, questions: forward,
    pickedAnswer: pick, submitted: false, answers: [] });
  const switched = restoreSession({ ...en, activeSession }, catalogue);
  collect(switched.questions);
  assert(switched.questions[0].options?.includes(switched.restored?.pickedAnswer ?? "") === true &&
    (switched.restored?.pickedAnswer === item.definitionEn) === (pick === item.meaning),
    "Pending Turkish selection maps to the corresponding English option without changing correctness");
}
const first = view.allQuestions[0];
const synonym = { ...first, id: "alias", word: "alias", meaning: first.meaning.toUpperCase() };
for (const form of ["PICK_THE_WORD", "MEANING_MATCH", "FILL_BLANK"] as const) {
  const q = presentQuestion(first, form);
  const alias = form === "MEANING_MATCH" ? synonym.meaning : synonym.word;
  const options = randomizeDistractors(q, [synonym, ...view.getQuestionsByLevel(first.level)], random, [alias]);
  assert(!options.wrongOptions.includes(alias), "Identical English definitions cannot compete in " + form);
}
// Unlike the language scan, this also catches ASCII-only words such as "seri".
const allowedWords = new Set(["XP", "Lingterra", "A1", "A2"]);
const literals: string[] = [];

function isDisplayedLiteral(node: ts.Node): node is ts.StringLiteralLike | ts.JsxText | ts.TemplateLiteralToken {
  if (ts.isJsxText(node)) return true;
  if (ts.isTemplateLiteralToken(node)) {
    // Computed translation keys and ISO midnight suffixes are data, not copy.
    const template = ts.isTemplateTail(node) || ts.isTemplateMiddle(node) ? node.parent.parent : node.parent;
    if (ts.isElementAccessExpression(template) || ts.isElementAccessExpression(template.parent)) return false;
    return !/^T00:00:00Z?$/.test(node.text);
  }
  if (!ts.isStringLiteral(node)) return false;
  let value: ts.Node = node;
  while (ts.isConditionalExpression(value.parent) && value.parent.condition !== value) value = value.parent;
  return ts.isJsxExpression(value.parent) && !ts.isJsxAttribute(value.parent.parent);
}

function checkLiteral(node: ts.Node, file: string) {
  if (!isDisplayedLiteral(node)) return;
  for (const word of node.text.match(/\p{L}[\p{L}\p{N}]*/gu) ?? []) {
    if (!allowedWords.has(word)) literals.push(file + ": " + word);
  }
}

function collectScreenStrings(folder: string) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const file = join(folder, entry.name);
    if (entry.isDirectory()) collectScreenStrings(file);
    if (!/\.tsx?$/.test(file)) continue;
    const root = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node) {
      checkLiteral(node, file);
      if (ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateLiteralToken(node)) collect(node.text);
      ts.forEachChild(node, visit);
    }
    visit(root);
  }
}
for (const folder of ["components", "screens", "app", "features"]) collectScreenStrings(join("src", folder));
assert(literals.length === 0, "Move literal UI words to src/i18n: " + literals.join(", "));
const forbidden = /[çşğıİüöÇĞŞÜÖ]|\b(kelime|anlam|seslendir|isim|fincan|okulda|yorgunuz|izler|gitmedi|gitti|evet|cevap|bugün|soru|tekrar|seviye|bilet|toplantı|arkadaş|lütfen|kitap|kapat|bir|için|veya|doğru|yanlış|ipucu|öğrenci|karşısında)\b/iu;
// The language picker names Turkish in Turkish on purpose.
const leaks = [...strings].filter(s => s !== copy.profile.turkish && forbidden.test(s));
assert(strings.size > 4000 && leaks.length === 0, "English catalogue, lessons, writing, notifications and UI are Turkish-free " + JSON.stringify(leaks.slice(0, 10)));
