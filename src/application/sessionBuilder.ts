import { getCurriculumTopics, getNextCurriculumLesson } from "../domain/learning/curriculum";
import { MeaningMatchQuestion } from "../domain/models/content";
import { UserData } from "../domain/models/user";
import { randomizeDistractors } from "../domain/practice/distractors";
import { formFor, presentQuestion } from "../domain/practice/questionForms";
import { toPickTheWordSession } from "../domain/practice/reverseMode";
import { dailyPlan, interleave } from "../domain/practice/dailyPlan";
import { Locale } from "../domain/models/locale";
import { createMeaningCatalogue } from "./meaningCatalogue";
import { QuestionCatalogue } from "./catalogue";
import { Clock, RandomSource } from "./ports";

/**
 * Picks new words ordered by increasing difficulty (1-5), with randomized order
 * within each difficulty group to prevent rote memorization while ensuring a gentle ramp.
 */
function pickByDifficulty(random: RandomSource, freshWords: MeaningMatchQuestion[], count: number) {
  const byDifficulty = new Map<number, MeaningMatchQuestion[]>();
  for (const q of freshWords) {
    const d = q.difficulty || 1;
    if (!byDifficulty.has(d)) byDifficulty.set(d, []);
    byDifficulty.get(d)!.push(q);
  }
  const ordered = [...byDifficulty.keys()].sort((a, b) => a - b).flatMap((d) => {
    const group = byDifficulty.get(d)!;
    return [...group].sort(() => random.next() - 0.5);
  });
  return ordered.slice(0, count);
}

export function createSessionBuilder(
  catalogue: QuestionCatalogue, random: RandomSource, clock: Pick<Clock, "now">,
  currentLanguage: () => Locale = () => "tr",
) {
  const forLanguage = createMeaningCatalogue(catalogue);
  const { getQuestionsByLevel } = catalogue;
  const pickNewWords = pickByDifficulty.bind(null, random);
  /** Preserve lesson, unit and topic priority within the fresh share. */
  function curriculumWords(userData: UserData, freshLevelQuestions: MeaningMatchQuestion[], sessionSize: number) {
    const levelQuestions = getQuestionsByLevel(userData.level);
    if (!freshLevelQuestions.length || !sessionSize) return [];

    const knownIds = Array.from(
      new Set([...(userData.solvedQuestionIds || []), ...(userData.rewardedQuestionIds || [])])
    );
    const nextLesson = getNextCurriculumLesson({
      level: userData.level,
      questions: levelQuestions,
      solvedIds: knownIds,
      learningProgress: userData.learningProgress,
      locale: userData.locale,
      topicAssessments: userData.topicAssessments,
    });

    const orderedCandidates: MeaningMatchQuestion[] = [];
    const seenIds = new Set<string>();
    const appendGroup = (group: MeaningMatchQuestion[]) => {
      const remainingNeeded = sessionSize - orderedCandidates.length;
      if (remainingNeeded <= 0) return;
      const unseen = group.filter((q) => !seenIds.has(q.id));
      if (unseen.length === 0) return;
      const picked = pickNewWords(unseen, remainingNeeded);
      for (const q of picked) {
        seenIds.add(q.id);
        orderedCandidates.push(q);
      }
    };

    if (nextLesson) {
      const lessonSet = new Set(nextLesson.questionIds);
      appendGroup(freshLevelQuestions.filter((q) => lessonSet.has(q.id)));
      appendGroup(freshLevelQuestions.filter((q) => q.unitId === nextLesson.unitId));
      appendGroup(freshLevelQuestions.filter((q) => q.topicId === nextLesson.topicId));
    }

    if (orderedCandidates.length < sessionSize) {
      const topicOrder = getCurriculumTopics(userData.level).map((topic) => topic.id);
      for (const topicId of topicOrder) {
        appendGroup(freshLevelQuestions.filter((q) => q.topicId === topicId));
        if (orderedCandidates.length >= sessionSize) break;
      }
      appendGroup(freshLevelQuestions);
    }

    return orderedCandidates;
  }

  function prepareQuestions(
    questions: MeaningMatchQuestion[], progress: UserData["learningProgress"], reverse = false,
    language = currentLanguage(),
  ) {
    const view = forLanguage(language);
    const items = language === "en" ? questions.flatMap(q => view.getQuestionById(q.id) ?? []) : questions;
    if (reverse) return toPickTheWordSession(items, view.getQuestionsByLevel, random.next);
    return items.map(q => randomizeDistractors(
      presentQuestion(q, formFor(progress?.[q.id])), view.getQuestionsByLevel(q.level), random.next,
    ));
  }

  function retryQuestion(current: MeaningMatchQuestion, progress: UserData["learningProgress"]) {
    const original = catalogue.getQuestionById(current.id);
    const language = current.inEnglish ? "en" : "tr";
    return original ? prepareQuestions([original], progress, current.manualReverse, language)[0] : current;
  }

  function planDailySession(user: UserData, reverse = false) {
    const { reviews, freshWords, freshCount } = dailyPlan(
      user, forLanguage(user.meaningLanguage).getAllQuestions(), clock.now(),
    );
    const fresh = curriculumWords(user, freshWords, freshCount);
    return {
      questions: prepareQuestions(interleave(reviews, fresh), user.learningProgress, reverse, user.meaningLanguage),
      reviewCount: reviews.length,
      freshCount: fresh.length,
    };
  }

  const buildDailySession = (user: UserData) => planDailySession(user).questions;

  return { pickNewWords, buildDailySession, planDailySession, prepareQuestions, retryQuestion };
}
