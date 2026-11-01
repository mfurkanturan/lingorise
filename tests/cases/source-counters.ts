import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { mergeUserData } from "../../src/domain/sync/progressMerge";
import { addToHistoryEntry, addXp, mergeHistoryEntries, mergeXp, settleCounts } from "../../src/domain/sync/sourceCounters";
import { assert } from "../support/assertions";

const base = { ...DEFAULT_USER_DATA };
const now = new Date("2026-10-05T12:00:00Z");

// Data from before sources: the whole total is legacy, and merging two such copies keeps the higher one.
assert(settleCounts(undefined, 500).legacy === 500, "XP without sources is counted as legacy");
assert(mergeXp({ ...base, xp: 300 }, { ...base, xp: 500 }).xp === 500, "Two pre-source copies keep the higher XP, as before");

// Two devices earning at once both count.
const start = { ...base, xp: 100 };
const phone = { ...start, ...addXp(start, "device:phone", 30) };
const tablet = { ...start, ...addXp(start, "device:tablet", 20) };
assert(mergeXp(phone, tablet).xp === 150, "XP earned on two devices at once adds up");
assert(mergeUserData(phone, tablet, now).xp === 150 && mergeUserData(tablet, phone, now).xp === 150, "The merge adds both devices' XP in either direction");

// A guest is a source of its own: importing it adds its XP once.
const guest = { ...base, ...addXp(base, "guest:g1", 40) };
const account = { ...base, ...addXp({ ...base, xp: 200 }, "device:phone", 10) };
const imported = mergeUserData(guest, account, now);
assert(imported.xp === 250, "Importing a guest adds its XP to the account's");
assert(mergeUserData(guest, imported, now).xp === 250, "Importing the same guest again adds nothing");
const guestLater = { ...guest, ...addXp(guest, "guest:g1", 15) };
assert(mergeUserData(guestLater, imported, now).xp === 265, "A guest that kept playing adds only the difference");

// An older app version that only writes the total: the extra goes to legacy, nothing is lost or doubled.
const olderClient = { ...phone, xp: phone.xp + 25, xpBySource: phone.xpBySource };
assert(mergeXp(olderClient, phone).xp === 155, "XP written by an older app version is kept once");

// Merging is order-independent and idempotent.
const twice = mergeUserData(mergeUserData(phone, tablet, now), tablet, now);
assert(twice.xp === 150, "Merging the same copy twice changes nothing");

// Daily practice counts follow the same rules.
const day = { date: "2026-10-05", answers: 4, correct: 3, xp: 30 };
const phoneDay = addToHistoryEntry(day, "device:phone", true, 10);
const tabletDay = addToHistoryEntry(day, "device:tablet", false, 0);
const mergedDay = mergeHistoryEntries(phoneDay, tabletDay);
assert(mergedDay.answers === 6 && mergedDay.correct === 4 && mergedDay.xp === 40, "Answers from two devices on the same day add up");
assert(mergeHistoryEntries(mergedDay, phoneDay).answers === 6, "Merging a day twice changes nothing");
