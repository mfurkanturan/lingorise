import { deleteField, doc, Firestore, runTransaction, serverTimestamp } from "firebase/firestore";
import { localDayKey } from "../domain/calendar";
import { LearningItemProgress, UserData } from "../domain/models/user";
import { planLearningWrite } from "../domain/sync/learningWrite";
import { mergeForUpload } from "../domain/sync/progressMerge";
import { normalizeUserData } from "../domain/user/normalization";
import { nowDate } from "../utils/clock";

/**
 * Firestore returns serverTimestamp() fields as Timestamp objects, not plain
 * numbers. Every other layer (merge logic, storage, tests) works in epoch ms,
 * so the conversion happens once, right at the network boundary.
 */
function resolveServerSyncedTimestamps(
  learningProgress: Record<string, LearningItemProgress> | undefined
): Record<string, LearningItemProgress> | undefined {
  if (!learningProgress || typeof learningProgress !== "object") return learningProgress;
  const resolved: Record<string, LearningItemProgress> = {};
  for (const [id, item] of Object.entries(learningProgress)) {
    const raw: unknown = (item as LearningItemProgress & { serverSyncedAt?: unknown }).serverSyncedAt;
    const time = raw as { toMillis?: () => number } | null | undefined;
    const serverSyncedAt =
      typeof time?.toMillis === "function" ? time.toMillis() : typeof raw === "number" ? raw : undefined;
    resolved[id] = { ...item, serverSyncedAt };
  }
  return resolved;
}

function resolveServerDate(raw: unknown): string | undefined {
  if (!raw) return undefined;
  if (typeof raw === "string") return raw.includes("T") ? localDayKey(new Date(raw)) : raw;
  const time = raw as { toDate?: () => Date; toMillis?: () => number };
  if (typeof time.toDate === "function") return localDayKey(time.toDate());
  if (typeof time.toMillis === "function") return localDayKey(new Date(time.toMillis()));
  return typeof raw === "number" ? localDayKey(new Date(raw)) : undefined;
}

/** A users/{uid} document with its server timestamps turned into plain values. */
export function fromServerDocument(raw: unknown): UserData {
  const data = raw as UserData & { lastKnownServerDate?: unknown };
  return {
    ...data,
    learningProgress: resolveServerSyncedTimestamps(data.learningProgress) || {},
    lastKnownServerDate: resolveServerDate(data.lastKnownServerDate),
  };
}

/** The transaction behind syncUserData. It takes the database, so the emulator tests run this same write. */
export function writeAccountDocument(db: Firestore, userId: string, data: UserData): Promise<UserData> {
  return runTransaction(db, async transaction => {
    const ref = doc(db, "users", userId);
    const snap = await transaction.get(ref);
    const server = snap.exists() ? fromServerDocument(snap.data()) : null;
    const stored = server ? mergeForUpload(data, normalizeUserData(server, Date.now), nowDate()) : data;
    // An in-progress practice belongs to this device and profile. Do not
    // write it into the account document during ordinary synchronization.
    const {
      activeSession: _activeSession,
      lastCompletedWord: _lastCompletedWord,
      counterSource: _counterSource,
      learningProgress,
      ...accountData
    } = stored;
    // Compared with what the server holds as it is, before normalization, so a
    // record normalization repaired is written back repaired.
    const { writes } = planLearningWrite(learningProgress || {}, server?.learningProgress || {}, {
      stamp: serverTimestamp, remove: deleteField,
    });
    // Never an empty map: merged into the document, it would replace every record.
    const records = Object.keys(writes).length > 0 ? { learningProgress: writes } : {};
    transaction.set(ref, {
      ...accountData,
      ...records,
      userId,
      lastKnownServerDate: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }, { merge: true });
    return stored;
  });
}
