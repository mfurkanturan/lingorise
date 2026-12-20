export type LessonText = { tr: string; en: string };
export type SkillMode = "grammar" | "listening";
export type SkillLessonLevel = "A1" | "A2";

export type LessonQuestion = {
  prompt: LessonText;
  options: LessonText[];
  answer: number;
  reason: LessonText;
};

export interface GrammarStep {
  heading: LessonText;
  teaching: LessonText;
  example: string;
  task: LessonText;
  hint: LessonText;
  answers: string[];
}

export interface Lesson {
  title: LessonText;
  introduction: LessonText;
  guided?: GrammarStep[];
  examples?: string[];
  examplesEn?: string[];
  passage?: string;
  clues?: readonly string[];
  questions: LessonQuestion[];
}

export const unitStages = ["words", "grammar", "listening", "reading"] as const;
export type UnitStage = typeof unitStages[number];

export type UnitWriting = { prompt: LessonText; answers: string[]; hint: LessonText };
export interface EverydayUnit {
  id: string; title: LessonText; words: string[]; wordsEn: string[]; wordCheck: LessonQuestion;
  rule: LessonText; example: string; exampleEn?: string; writing: UnitWriting; review: UnitWriting;
  passage: string; evidence: string; listening: LessonQuestion;
  document: string; reading: LessonQuestion;
}

export interface ReadingNote extends Omit<LessonQuestion, "prompt"> {
  id: string;
  title: LessonText;
  document: string;
  question: LessonText;
}

export interface LessonCatalogue {
  skillLessons: Record<SkillLessonLevel, Record<SkillMode, Lesson[]>>;
  everydayUnits: EverydayUnit[];
  readingNotes: ReadingNote[];
}
