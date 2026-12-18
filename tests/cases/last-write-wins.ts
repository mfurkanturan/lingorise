import { DEFAULT_USER_DATA } from "../../src/domain/user/normalization";
import { mergeFavorites, mergeSettings, stampSettingChanges, toggleFavorite } from "../../src/domain/sync/lastWriteWins";
import { assert } from "../support/assertions";

const base = { ...DEFAULT_USER_DATA };

// Settings: the later stamped change wins in either direction; unstamped data keeps the remote value.
const muted = stampSettingChanges(base, { ...base, soundEnabled: false }, 100);
const unmuted = stampSettingChanges(muted, { ...muted, soundEnabled: true }, 200);
assert(mergeSettings(muted, unmuted).soundEnabled === true && mergeSettings(unmuted, muted).soundEnabled === true, "The later setting change wins whichever side it is on");
assert(mergeSettings({ ...base, soundEnabled: false }, { ...base, soundEnabled: true }).soundEnabled === true, "Without stamps the remote setting wins, as before");
assert(stampSettingChanges(base, { ...base }, 300).settingsChangedAt === undefined, "Unchanged settings are not stamped");

// Favourites: an unmark later than the mark removes the word on both sides.
const marked = { ...base, ...toggleFavorite(base, "w1", 100) };
const unmarked = { ...marked, ...toggleFavorite(marked, "w1", 200) };
assert(!mergeFavorites(marked, unmarked).favoriteWordIds.includes("w1") && !mergeFavorites(unmarked, marked).favoriteWordIds.includes("w1"), "A later unmark is not undone by an older mark");
const otherWord = { ...base, ...toggleFavorite(base, "w2", 150) };
assert(mergeFavorites(marked, otherWord).favoriteWordIds.sort().join() === "w1,w2", "Different words marked on two devices are both kept");
assert(mergeFavorites({ ...base, favoriteWordIds: ["a"] }, { ...base, favoriteWordIds: ["b"] }).favoriteWordIds.sort().join() === "a,b", "Without stamps favourites are unioned, as before");
