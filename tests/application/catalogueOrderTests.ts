import { MeaningMatchQuestion } from "../../src/domain/models/content";
import { assert } from "../support/assertions";
import { allQuestions } from "../support/bundledCatalogue";
import { fixture } from "./applicationTests";

/** Two level loads in flight, the earlier one answering last: only the latest request applies. */
export async function runCatalogueOrderTests() {
  const { app, deps } = fixture();
  const answers = new Map<string, (questions: MeaningMatchQuestion[]) => void>();
  deps.catalogue.load = level => new Promise(resolve => {
    answers.set(level, questions => resolve({ questions, version: "test", source: "remote" }));
  });
  const [a2, b1] = ["A2", "B1"].map(level => allQuestions.find(question => question.level === level)!);
  const remote = (question: MeaningMatchQuestion) => ({ ...question, meaning: `${question.meaning} (remote)` });
  const earlier = app.loadCatalogue("A2");
  const later = app.loadCatalogue("B1");
  answers.get("B1")!([remote(b1)]);
  await later;
  answers.get("A2")!([remote(a2)]);
  await earlier;
  const meaning = (id: string) => app.sessionCatalogue.getQuestionById(id)?.meaning;
  assert(meaning(b1.id) === remote(b1).meaning, "The latest level load is applied");
  assert(meaning(a2.id) === a2.meaning, "An earlier level load that answers last changes nothing");
}
