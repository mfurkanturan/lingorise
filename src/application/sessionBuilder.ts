import { getCurriculumTopics, getNextCurriculumLesson } from "../domain/learning/curriculum";
import { MeaningMatchQuestion } from "../domain/models/content";
import { UserData } from "../domain/models/user";
import { randomizeDistractors } from "../domain/practice/distractors";
import { formFor, presentQuestion } from "../domain/practice/questionForms";
import { toPickTheWordSession } from "../domain/practice/reverseMode";
import { dailyPlan, interleave } from "../domain/practice/dailyPlan";
import { QuestionCatalogue } from "./catalogue";
import { Clock, RandomSource } from "./ports";

export function createSessionBuilder(
  catalogue: QuestionCatalogue, random: RandomSource, clock: Pick<Clock, "now">,
) {
  const { getQuestionsByLevel } = catalogue;
  /**
   * Picks new words ordered by increasing difficulty (1-5), with randomized order
   * within each difficulty group to prevent rote memorization while ensuring a gentle ramp.
   */
  function pickNewWords(freshWords: MeaningMatchQuestion[], count: number): MeaningMatchQuestion[] {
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
  ) {
    if (reverse) return toPickTheWordSession(questions, getQuestionsByLevel, random.next);
    return questions.map(q => randomizeDistractors(
      presentQuestion(q, formFor(progress?.[q.id])), getQuestionsByLevel(q.level), random.next,
    ));
  }

  function planDailySession(user: UserData, reverse = false) {
    const { reviews, freshWords, freshCount } = dailyPlan(user, catalogue.getAllQuestions(), clock.now());
    const fresh = curriculumWords(user, freshWords, freshCount);
    return {
      questions: prepareQuestions(interleave(reviews, fresh), user.learningProgress, reverse),
      reviewCount: reviews.length,
      freshCount: fresh.length,
    };
  }

  const buildDailySession = (user: UserData) => planDailySession(user).questions;

  return { pickNewWords, buildDailySession, planDailySession, prepareQuestions };
}
