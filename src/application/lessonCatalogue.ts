import { LessonCatalogue } from "../domain/models/lessons";

const noLessons = { grammar: [], listening: [] };

/** Used when the catalogue repository ships no lessons (for example in test doubles). */
export const EMPTY_LESSON_CATALOGUE: LessonCatalogue = {
  skillLessons: { A1: noLessons, A2: noLessons },
  everydayUnits: [],
  readingNotes: [],
};
