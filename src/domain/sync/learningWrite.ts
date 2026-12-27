import { LearningItemProgress } from "../models/user";

/**
 * A commit may hold at most 500 field transforms. The account write adds two
 * document stamps of its own, so words take at most this many.
 */
export const MAX_RECORD_STAMPS = 450;

type RecordField = Exclude<keyof LearningItemProgress, "serverSyncedAt">;

/** Every field of a word's record this app knows. A field added to the type must be added here. */
const RECORD_FIELDS = Object.keys({
  status: true, attempts: true, correctCount: true, wrongCount: true, consecutiveWrongCount: true,
  repetitions: true, distinctCorrectDays: true, lastCorrectDate: true, intervalDays: true,
  easeFactor: true, nextReviewAt: true, lastAnsweredAt: true,
} satisfies Record<RecordField, true>) as RecordField[];

/** The store's own values: a server time stamp, and the removal of a field. */
export interface WriteSentinels<Sentinel> {
  stamp: () => Sentinel;
  remove: () => Sentinel;
}

type Records = Record<string, LearningItemProgress>;

const byId = (a: string, b: string) => (a < b ? -1 : 1);

const changedRecord = (winner: LearningItemProgress, stored: LearningItemProgress | undefined) =>
  !stored || RECORD_FIELDS.some(field => winner[field] !== stored[field]);

/** The winner's known fields; a field it leaves unset that the server holds is removed. */
function recordFields<Sentinel>(winner: LearningItemProgress, stored: LearningItemProgress | undefined,
  remove: () => Sentinel) {
  const fields: Record<string, unknown> = {};
  for (const field of RECORD_FIELDS) {
    if (winner[field] !== undefined) fields[field] = winner[field];
    else if (stored?.[field] !== undefined) fields[field] = remove();
  }
  return fields;
}

/**
 * The learning records an account write sends, merged into the server's copy.
 * A record the server already holds unchanged is not sent, so it keeps its
 * stamp. A changed one is sent whole. Only fields this app knows are compared
 * or removed, so a field a newer app added is left alone. A stamp is the
 * server time a record was stamped with its content. Changed records are
 * stamped first, then ones the server holds unstamped. A changed record left
 * over the limit loses its old stamp, which belonged to other content; later
 * syncs stamp it.
 */
export function planLearningWrite<Sentinel>(winners: Records, server: Records,
  sentinels: WriteSentinels<Sentinel>, cap = MAX_RECORD_STAMPS) {
  const ids = Object.keys(winners).sort(byId);
  const changed = ids.filter(id => changedRecord(winners[id], server[id]));
  const changedIds = new Set(changed);
  const unstamped = ids.filter(id => !changedIds.has(id) && server[id]?.serverSyncedAt === undefined);
  const stamped = new Set([...changed, ...unstamped].slice(0, cap));
  const writes: Record<string, Record<string, unknown>> = {};
  for (const id of changed) {
    const fields = recordFields(winners[id], server[id], sentinels.remove);
    if (stamped.has(id)) fields.serverSyncedAt = sentinels.stamp();
    else if (server[id]?.serverSyncedAt !== undefined) fields.serverSyncedAt = sentinels.remove();
    writes[id] = fields;
  }
  for (const id of unstamped) if (stamped.has(id)) writes[id] = { serverSyncedAt: sentinels.stamp() };
  return { writes, stamps: stamped.size };
}
