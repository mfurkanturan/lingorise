import { LevelCode, MeaningMatchQuestion } from "../../domain/models/content";
import { UserData } from "../../domain/models/user";

export const NOTEBOOK_STATUSES = ["allWords", "statusLearned", "mistakes", "dueWords"] as const;
export type NotebookStatus = typeof NOTEBOOK_STATUSES[number];

export interface NotebookFilter {
  query: string;
  level: LevelCode | "ALL";
  status: NotebookStatus;
  learnedIds: ReadonlySet<string>;
  learningProgress?: UserData["learningProgress"];
  now: number;
}

function matchesQuery(question: MeaningMatchQuestion, query: string) {
  const needle = query.toLowerCase().trim();
  if (!needle) return true;
  const word = (question.word || question.prompt || "").toLowerCase();
  const meaning = (question.meaning || question.answer || "").toLowerCase();
  return word.includes(needle) || meaning.includes(needle);
}

function matchesStatus(question: MeaningMatchQuestion, filter: NotebookFilter) {
  const item = filter.learningProgress?.[question.id];
  switch (filter.status) {
    case "allWords": return true;
    case "statusLearned": return filter.learnedIds.has(question.id);
    case "mistakes": return !!item && item.wrongCount > 0 && item.repetitions === 0;
    case "dueWords": return !!item && item.attempts > 0 && item.nextReviewAt > 0 && item.nextReviewAt <= filter.now;
  }
}

/** Words shown in the notebook for the chosen search text, level and learning status. */
export function filterNotebookWords(words: MeaningMatchQuestion[], filter: NotebookFilter) {
  return words.filter(question => matchesQuery(question, filter.query)
    && (filter.level === "ALL" || question.level === filter.level)
    && matchesStatus(question, filter));
}
