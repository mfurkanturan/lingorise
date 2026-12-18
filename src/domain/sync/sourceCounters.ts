import { PracticeHistoryEntry, UserData } from "../models/user";

/**
 * Counters that several copies of a profile add to independently: every
 * source (one profile copy on one install, or one guest) only ever raises its
 * own count, so merging takes each source's highest count and the total is
 * their sum. Two devices earning at once both count, and importing the same
 * guest twice adds nothing the second time.
 *
 * "legacy" holds what no source accounts for: XP from before sources existed,
 * or a total written by an older app version that only knows the total.
 */
export const LEGACY_SOURCE = "legacy";

export type SourceCounts = Record<string, number>;
type HistoryCounts = NonNullable<PracticeHistoryEntry["bySource"]>;
const HISTORY_FIELDS = ["answers", "correct", "xp"] as const;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Counts with any unexplained part of `total` assigned to the legacy source. */
export function settleCounts(counts: SourceCounts | undefined, total: number): SourceCounts {
  const settled = { ...(counts ?? {}) };
  const explained = sum(Object.entries(settled)
    .filter(([source]) => source !== LEGACY_SOURCE)
    .map(([, value]) => value));
  const legacy = Math.max(settled[LEGACY_SOURCE] ?? 0, (total || 0) - explained);
  if (legacy > 0) settled[LEGACY_SOURCE] = legacy;
  else delete settled[LEGACY_SOURCE];
  return settled;
}

export function mergeCounts(left: SourceCounts, right: SourceCounts): SourceCounts {
  const merged: SourceCounts = { ...left };
  for (const [source, value] of Object.entries(right)) merged[source] = Math.max(merged[source] ?? 0, value);
  return merged;
}

export const totalCount = (counts: SourceCounts) => sum(Object.values(counts));

export function mergeXp(local: UserData, remote: UserData): Pick<UserData, "xp" | "xpBySource"> {
  const localCounts = settleCounts(local.xpBySource, local.xp);
  const xpBySource = mergeCounts(localCounts, settleCounts(remote.xpBySource, remote.xp));
  return { xp: totalCount(xpBySource), xpBySource };
}

/** Adds XP earned by `source`. */
export function addXp(data: UserData, source: string, amount: number): Pick<UserData, "xp" | "xpBySource"> {
  const xpBySource = settleCounts(data.xpBySource, data.xp);
  if (amount > 0) xpBySource[source] = (xpBySource[source] ?? 0) + amount;
  return { xp: totalCount(xpBySource), xpBySource };
}

function settleHistory(entry: PracticeHistoryEntry): HistoryCounts {
  const settled: HistoryCounts = { ...(entry.bySource ?? {}) };
  const sources = new Set([...Object.keys(settled), LEGACY_SOURCE]);
  const legacy = { answers: 0, correct: 0, xp: 0 };
  for (const field of HISTORY_FIELDS) {
    const explained = sum([...sources]
      .filter(source => source !== LEGACY_SOURCE)
      .map(source => settled[source]?.[field] ?? 0));
    legacy[field] = Math.max(settled[LEGACY_SOURCE]?.[field] ?? 0, (entry[field] || 0) - explained);
  }
  if (legacy.answers || legacy.correct || legacy.xp) settled[LEGACY_SOURCE] = legacy;
  else delete settled[LEGACY_SOURCE];
  return settled;
}

function historyEntry(date: string, bySource: HistoryCounts): PracticeHistoryEntry {
  const counts = Object.values(bySource);
  return {
    date,
    answers: sum(counts.map(count => count.answers)),
    correct: sum(counts.map(count => count.correct)),
    xp: sum(counts.map(count => count.xp)),
    bySource,
  };
}

function maxHistoryCounts(left: HistoryCounts[string], right: HistoryCounts[string]): HistoryCounts[string] {
  return {
    answers: Math.max(left.answers, right.answers),
    correct: Math.max(left.correct, right.correct),
    xp: Math.max(left.xp, right.xp),
  };
}

/** One day's practice from two copies: per source, the higher count of each field. */
export function mergeHistoryEntries(left: PracticeHistoryEntry, right: PracticeHistoryEntry): PracticeHistoryEntry {
  const merged = settleHistory(left);
  for (const [source, counts] of Object.entries(settleHistory(right))) {
    const existing = merged[source];
    merged[source] = existing ? maxHistoryCounts(existing, counts) : counts;
  }
  return historyEntry(left.date, merged);
}

/** Records one answer by `source` in a day's practice. */
export function addToHistoryEntry(
  entry: PracticeHistoryEntry,
  source: string,
  correct: boolean,
  xp: number,
): PracticeHistoryEntry {
  const bySource = settleHistory(entry);
  const current = bySource[source] ?? { answers: 0, correct: 0, xp: 0 };
  bySource[source] = {
    answers: current.answers + 1,
    correct: current.correct + (correct ? 1 : 0),
    xp: current.xp + xp,
  };
  return historyEntry(entry.date, bySource);
}
