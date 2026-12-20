import { MeaningMatchQuestion } from "../models/content";
import { UserData } from "../models/user";
import { getDueReviewItems } from "../review/spacedRepetition";

export type DailyQuestion = Pick<MeaningMatchQuestion, "id" | "level">;

/** Shared by rollover and session construction. Neither curriculum draws nor jitter run here. */
export function dailyPlan<T extends DailyQuestion>(user: UserData, questions: readonly T[], now: number) {
  const byId = new Map(questions.map(q => [q.id, q]));
  const rewarded = new Set(user.rewardedQuestionIds);
  const freshWords = [...byId.values()].filter(q =>
    q.level === user.level && !rewarded.has(q.id) && !user.learningProgress?.[q.id]?.attempts
  );

  const due = getDueReviewItems(user.learningProgress, now).filter(item => byId.has(item.questionId));
  const size = user.practiceSessionSize || 20;
  const limit = freshWords.length ? Math.floor(size / 2) : Math.ceil(size / 2);
  const reviews = due.slice(0, limit).map(item => byId.get(item.questionId)!);
  // An unfinished level can be down to mistakes still inside the relearn delay.
  // These retries do not count as due for the review quest or rollover telemetry.
  if (!freshWords.length && !due.length) {
    const retries = [...byId.values()].filter(q =>
      q.level === user.level && !rewarded.has(q.id) && user.learningProgress?.[q.id]?.attempts
    );
    retries.sort((a, b) => user.learningProgress[a.id].nextReviewAt - user.learningProgress[b.id].nextReviewAt ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    reviews.push(...retries.slice(0, limit));
  }
  const freshCount = Math.min(freshWords.length, size - reviews.length);
  return { freshWords, freshCount, reviews, pendingReviewsAtOpen: due.length };
}

/** Open with the strongest selected review, then work through the weakest in priority order. */
export function interleave<T>(reviews: readonly T[], fresh: readonly T[]): T[] {
  if (!reviews.length) return [...fresh];
  const ordered = [reviews[reviews.length - 1], ...reviews.slice(0, -1)];
  const total = reviews.length + fresh.length;
  let review = 0;
  return Array.from({ length: total }, (_, index) => {
    const slot = Math.round(review * total / reviews.length);
    return index === slot ? ordered[review++] : fresh[index - review];
  });
}
