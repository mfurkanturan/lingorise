import { MeaningMatchQuestion } from "../../src/domain/models/content";
import { LearningItemProgress } from "../../src/domain/models/user";
import { filterNotebookWords, NotebookFilter } from "../../src/features/progress/notebookFilter";
import { assert } from "../support/assertions";

const word = (id: string, level: "A1" | "A2", text: string, meaning: string) =>
  ({ id, level, word: text, meaning } as MeaningMatchQuestion);
const words = [word("w1", "A1", "apple", "elma"), word("w2", "A1", "bread", "ekmek"), word("w3", "A2", "river", "nehir")];
const progress = (fields: Partial<LearningItemProgress>) => fields as LearningItemProgress;
const base: NotebookFilter = {
  query: "", level: "ALL", status: "allWords", learnedIds: new Set(["w1"]), now: 1000,
  learningProgress: {
    w2: progress({ wrongCount: 2, repetitions: 0, attempts: 2, nextReviewAt: 0 }),
    w3: progress({ wrongCount: 0, repetitions: 1, attempts: 1, nextReviewAt: 900 }),
  },
};
const ids = (filter: Partial<NotebookFilter>) => filterNotebookWords(words, { ...base, ...filter }).map(item => item.id).join(",");

assert(ids({}) === "w1,w2,w3", "Notebook shows every word without filters");
assert(ids({ query: " EKMEK " }) === "w2", "Notebook search matches the meaning, ignoring case and spaces");
assert(ids({ level: "A2" }) === "w3", "Notebook level filter keeps one level");
assert(ids({ status: "statusLearned" }) === "w1", "Learned filter uses solved words");
assert(ids({ status: "mistakes" }) === "w2", "Mistakes filter keeps wrong answers not yet recovered");
assert(ids({ status: "dueWords" }) === "w3", "Due filter keeps words whose review time has passed");
