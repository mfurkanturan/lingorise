import { LessonCatalogue } from "../domain/models/lessons";

const noLessons = { grammar: [], listening: [] };

/** Used when the catalogue repository ships no lessons (for example in test doubles). */
export const EMPTY_LESSON_CATALOGUE: LessonCatalogue = {
  skillLessons: { A1: noLessons, A2: noLessons },
  everydayUnits: [],
  readingNotes: [],
};

/** Select parallel examples and word glosses that do not use the bilingual text shape. */
export function englishLessons(source: LessonCatalogue): LessonCatalogue {
  const skills = (level: "A1" | "A2") => ({
    ...source.skillLessons[level],
    grammar: source.skillLessons[level].grammar.map(lesson => ({ ...lesson, examples: lesson.examplesEn })),
  });
  return {
    skillLessons: { A1: skills("A1"), A2: skills("A2") },
    readingNotes: source.readingNotes,
    everydayUnits: source.everydayUnits.map(unit => ({
      ...unit, words: unit.wordsEn, example: unit.exampleEn ?? unit.example,
    })),
  };
}
