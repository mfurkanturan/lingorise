import { Lesson, LessonCatalogue, LessonQuestion } from "../domain/models/lessons";

const noLessons = { grammar: [], listening: [] };

/** Used when the catalogue repository ships no lessons (for example in test doubles). */
export const EMPTY_LESSON_CATALOGUE: LessonCatalogue = {
  skillLessons: { A1: noLessons, A2: noLessons },
  everydayUnits: [],
  readingNotes: [],
};

type Quiz = Pick<LessonQuestion, "options" | "answer">;

/** Lesson quizzes have bilingual choices instead of vocabulary ids. Keep the same level and activity. */
function fourthChoice<T extends Quiz>(quiz: T, pool: Quiz[]): T {
  if (quiz.options.length !== 3) return quiz;
  const others = pool.filter(other => other !== quiz);
  const wrong = others.flatMap(other => other.options.filter((_, index) => index !== other.answer));
  const unused = wrong.filter(candidate => quiz.options.every(option =>
    option.en.toLowerCase() !== candidate.en.toLowerCase() && option.tr.toLowerCase() !== candidate.tr.toLowerCase()
  ));
  if (!unused.length) return quiz;
  // Prefer a similar length. Keep the order stable across reopens and language changes.
  const length = quiz.options[quiz.answer].en.length;
  unused.sort((a, b) => Math.abs(a.en.length - length) - Math.abs(b.en.length - length));
  const options = [...quiz.options];
  const position = pool.indexOf(quiz) % 4;
  options.splice(position, 0, unused[0]);
  return { ...quiz, options, answer: quiz.answer + Number(position <= quiz.answer) };
}

function prepareSkill(lessons: Lesson[]) {
  const pool = lessons.flatMap(lesson => lesson.questions);
  return lessons.map(lesson => ({
    ...lesson, questions: lesson.questions.map(q => fourthChoice(q, pool)),
  }));
}

export function prepareLessons({ skillLessons, everydayUnits, readingNotes }: LessonCatalogue): LessonCatalogue {
  const prepareLevel = (level: "A1" | "A2") => ({
    grammar: prepareSkill(skillLessons[level].grammar),
    listening: prepareSkill(skillLessons[level].listening),
  });
  return {
    skillLessons: { A1: prepareLevel("A1"), A2: prepareLevel("A2") },
    everydayUnits: everydayUnits.map(unit => ({
      ...unit,
      wordCheck: fourthChoice(unit.wordCheck, everydayUnits.map(other => other.wordCheck)),
      listening: fourthChoice(unit.listening, everydayUnits.map(other => other.listening)),
      reading: fourthChoice(unit.reading, everydayUnits.map(other => other.reading)),
    })),
    readingNotes: readingNotes.map(note => fourthChoice(note, readingNotes)),
  };
}
