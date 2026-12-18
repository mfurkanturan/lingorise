export interface WritingTask {
  questionId: string;
  level: "B1" | "B2" | "C1" | "C2";
  target: string;
  acceptedForms: string[];
  instruction: { tr: string; en: string };
  example: string;
  minWords: number;
  requiredPhrase?: string[];
  reviewed: true;
}

export interface WritingCheck {
  target: "found" | "unconfirmed";
  phrase?: "found" | "unconfirmed";
  enoughWords: boolean;
  punctuation: boolean;
}

const tokens = (text: string) => text.toLocaleLowerCase("en-US").match(/[a-z]+(?:['’-][a-z]+)*/g) ?? [];
function includesSequence(haystack: string[], needle: string[]): boolean {
  return needle.length > 0 &&
    haystack.some((_, index) => needle.every((part, offset) => haystack[index + offset] === part));
}

export function evaluateWriting(task: WritingTask, response: string): WritingCheck {
  const text = response.trim();
  const words = tokens(text);
  const findForms = (forms: string[]) =>
    forms.some((form) => includesSequence(words, tokens(form))) ? "found" as const : "unconfirmed" as const;
  return {
    target: findForms(task.acceptedForms),
    ...(task.requiredPhrase?.length ? { phrase: findForms(task.requiredPhrase) } : {}),
    enoughWords: words.length >= task.minWords,
    punctuation: /[.!?]["'”’)]*$/.test(text),
  };
}

function hasAuthoredContent(task: WritingTask): boolean {
  return Boolean(
    task.instruction.tr.trim() && task.instruction.en.trim() && task.example.trim() &&
    task.acceptedForms.some((form) => form.trim()) && task.minWords > 0
  );
}

export function isWritingTaskReady(
  task: WritingTask | undefined,
  questionId: string,
  level: string,
  word: string,
): task is WritingTask {
  if (!task || !task.reviewed || task.questionId !== questionId || task.level !== level) return false;
  return task.target.toLowerCase() === word.toLowerCase() && hasAuthoredContent(task);
}

/** The answer that might open a writing offer. */
export interface WritingOfferAnswer {
  mode: string;
  isCorrect: boolean;
  alreadyOffered: boolean;
}

export function shouldOfferWriting(
  task: WritingTask | undefined,
  question: { id: string; level: string; word: string },
  { mode, isCorrect, alreadyOffered }: WritingOfferAnswer,
): boolean {
  return mode === "PRACTICE" && isCorrect && !alreadyOffered &&
    isWritingTaskReady(task, question.id, question.level, question.word);
}
