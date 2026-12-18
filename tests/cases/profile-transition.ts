import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { compareProfileProgress, selectAccountProgress, shouldOfferGuestMerge } from "../../src/domain/sync/profileTransition";
import { RemoteStateUnknownError } from "../../src/domain/sync/remoteSync";
import { classifyProfileFailure } from "../../src/domain/sync/profileFailure";
import { assert } from "../support/assertions";

const guest = { ...DEFAULT_USER_DATA, xp: 20, solvedQuestionIds: ["guest"] };
const cloud = { ...DEFAULT_USER_DATA, xp: 100, solvedQuestionIds: ["cloud"] };
const now = new Date("2026-11-01T12:00:00Z");
const accountOnly = selectAccountProgress(guest, { cache: null, remote: { status: "found", data: cloud }, empty: DEFAULT_USER_DATA }, "account", now);
assert(accountOnly.solvedQuestionIds.join() === "cloud", "Account-only selection does not import guest words");
const combined = selectAccountProgress(guest, { cache: null, remote: { status: "found", data: cloud }, empty: DEFAULT_USER_DATA }, "merge", now);
assert(combined.solvedQuestionIds.includes("guest") && combined.solvedQuestionIds.includes("cloud") && combined.xp === 100, "Explicit merge keeps both sets and maximum XP");
let failed = false;
try { selectAccountProgress(guest, { cache: null, remote: { status: "failed", error: new Error("offline") }, empty: DEFAULT_USER_DATA }, "merge", now); }
catch (error) { failed = error instanceof RemoteStateUnknownError; }
assert(failed, "Unknown cloud state prevents selection");
assert(shouldOfferGuestMerge(guest, { restoringSession: false, accountCached: true }, undefined, new Date()), "A fresh login offers the guest choice even when this account has a cache");
assert(!shouldOfferGuestMerge(guest, { restoringSession: true, accountCached: true }, undefined, new Date()), "Restoring the same cached account does not repeat the guest choice");
assert(shouldOfferGuestMerge({ ...DEFAULT_USER_DATA, favoriteWordIds: ["favorite"] }, { restoringSession: false, accountCached: false }, undefined, new Date()), "Favorites alone count as guest progress");
assert(!shouldOfferGuestMerge(DEFAULT_USER_DATA, { restoringSession: false, accountCached: false }, undefined, new Date()), "A completely empty guest profile needs no merge prompt");
assert(!shouldOfferGuestMerge({ ...DEFAULT_USER_DATA, onboardingCompleted: true }, { restoringSession: false, accountCached: false }, cloud, now), "Completing onboarding alone does not trigger a merge prompt");
assert(!shouldOfferGuestMerge({ ...cloud }, { restoringSession: false, accountCached: true }, cloud, now), "Previously merged identical progress does not trigger another prompt");
assert(!shouldOfferGuestMerge({ ...DEFAULT_USER_DATA, xp: 5 }, { restoringSession: false, accountCached: true }, cloud, now), "Lower guest XP alone does not change a more advanced account");
assert(shouldOfferGuestMerge({ ...DEFAULT_USER_DATA, xp: 5, solvedQuestionIds: ["new-guest-word"] }, { restoringSession: false, accountCached: true }, cloud, now), "Unique guest words trigger a prompt even when guest XP is lower");
assert(shouldOfferGuestMerge({ ...DEFAULT_USER_DATA, xp: 150 }, { restoringSession: false, accountCached: true }, cloud, now), "Higher guest XP triggers a prompt");
assert(classifyProfileFailure(new RemoteStateUnknownError({ code: "unavailable" })) === "connection", "Nested cloud read errors report the connection category");
assert(classifyProfileFailure({ code: "permission-denied" }) === "permission", "Permission errors are distinguished from connection errors");
assert(classifyProfileFailure({ code: "invalid-argument" }) === "data", "Profile serialization errors have a safe data category");
const comparison = compareProfileProgress({ ...guest, solvedQuestionIds: ["shared", "new", "new"] }, { ...cloud, solvedQuestionIds: ["shared", "old"] }, new Date());
assert(comparison.guestWords === 2 && comparison.accountWords === 2 && comparison.additionalWords === 1 && comparison.mergedXp === 100, "Profile comparison counts unique words and shows the actual maximum XP");
const zeroComparison = compareProfileProgress(DEFAULT_USER_DATA, cloud, new Date());
assert(zeroComparison.additionalWords === 0 && zeroComparison.mergedXp === 100, "An empty guest profile contributes no words and cannot reduce XP");
