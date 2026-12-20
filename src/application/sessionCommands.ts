import { LevelCode, MeaningMatchQuestion } from "../domain/models/content";
import { UserData } from "../domain/models/user";
import { createLearningCatalogue } from "./learningCatalogue";
import { TelemetryPort } from "./ports";
import { createSessionBuilder } from "./sessionBuilder";

export function createSessionCommands(
  builder: ReturnType<typeof createSessionBuilder>,
  learning: ReturnType<typeof createLearningCatalogue>,
  track: TelemetryPort["track"], getProgress: () => UserData["learningProgress"],
) {
  return {
    practice(
      user: Parameters<typeof builder.buildDailySession>[0],
      custom?: MeaningMatchQuestion[],
      reverse?: boolean,
    ) {
      const daily = custom?.length ? undefined : builder.planDailySession(user, reverse);
      const questions = daily?.questions ?? builder.prepareQuestions(
        custom ?? [], user.learningProgress, reverse, user.meaningLanguage,
      );
      if (!questions.length) return null;
      if (daily) track("practice_session_started", {
        freshCount: daily.freshCount, reviewCount: daily.reviewCount, reverseMode: Boolean(reverse),
      });
      return questions;
    },
    exam(level: LevelCode) {
      const questions = builder.prepareQuestions(learning.buildLevelExam(level), getProgress());
      if (!questions.length) return null;
      track("level_exam_started", { level, questionCount: questions.length });
      return questions;
    },
    checkpoint(level: LevelCode, topicId: string) {
      const questions = builder.prepareQuestions(learning.buildTopicCheckpoint(level, topicId), getProgress());
      if (!questions.length) return null;
      track("topic_checkpoint_started", { level, topicId, questionCount: questions.length });
      return questions;
    },
    complete(answers: Array<{ isCorrect: boolean }>, questionCount: number, sessionMode: string) {
      track("practice_session_completed", {
        questionsAnswered: answers.length, questionsTotal: questionCount,
        correctCount: answers.filter(answer => answer.isCorrect).length, sessionMode
      });
    },
  };
}
