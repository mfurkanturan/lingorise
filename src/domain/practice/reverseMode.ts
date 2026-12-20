import { LevelCode, MeaningMatchQuestion } from "../models/content";
import { randomizeDistractors } from "./distractors";
import { presentQuestion } from "./questionForms";

/** Manual reverse works even for a single word because all decoys come from its level. */
export function toPickTheWordSession(
  questions: MeaningMatchQuestion[],
  getQuestionsByLevel: (level: LevelCode) => MeaningMatchQuestion[],
  random: () => number,
): MeaningMatchQuestion[] {
  return questions.map(q => randomizeDistractors(
    { ...presentQuestion(q, "PICK_THE_WORD"), manualReverse: true }, getQuestionsByLevel(q.level), random,
  ));
}
