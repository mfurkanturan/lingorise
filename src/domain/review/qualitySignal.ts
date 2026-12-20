export type InferredQuality = 0 | 1 | 2 | 3 | 4 | 5;

export interface AnswerQualityMeta {
  /** Wall-clock time from the question appearing to this check, ms. */
  responseTimeMs: number;
  /** 1 on a clean first try; incremented for each prior wrong attempt on this same question. */
  attemptNumber: number;
  /** True even when the hint was hidden again before submission. */
  usedHint?: boolean;
}

/**
 * A clean first encounter scoring at least 4 earns a longer first interval.
 * - A hint or an earlier wrong attempt on the same question caps quality at
 *   3 even if the final answer was correct — it wasn't a clean recall.
 * - A clean, fast correct answer scores 5; clean but slow scores 4; still
 *   correct but slower still scores 3.
 */
export function inferQuality(
  responseTimeMs: number,
  usedHint: boolean,
  isCorrect: boolean,
  attemptNumber: number = 1
): InferredQuality {
  if (!isCorrect) return usedHint ? 1 : 0;
  if (usedHint || attemptNumber > 1) return 3;
  if (responseTimeMs < 3000) return 5;
  if (responseTimeMs < 8000) return 4;
  return 3;
}
