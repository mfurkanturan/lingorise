import type { LessonCatalogue } from "../domain/models/lessons";
import { everydayUnits, readingNotes } from "./everydayUnits";
import { skillLessons } from "./skillLessons";

export const LESSON_CATALOGUE: LessonCatalogue = { skillLessons, everydayUnits, readingNotes };
