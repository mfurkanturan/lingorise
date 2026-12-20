import { authEn } from "./auth";
import { homeEn } from "./home";
import { lessonsEn } from "./lessons";
import { onboardingEn } from "./onboarding";
import { practiceEn } from "./practice";
import { progressEn } from "./progress";
import { profileEn } from "./profile";
import { tr } from "./tr";

export const en = {
  auth: authEn,
  onboarding: onboardingEn,
  home: homeEn,
  game: practiceEn,
  progress: progressEn,
  profile: profileEn,
  lessons: lessonsEn,
  system: {
    errorBoundaryTitle: "Something unexpected happened",
    errorBoundarySubtitle: "Your garden is safe. Restart the app to pick up where you left off.",
    errorBoundaryRestart: "Restart Application",
    loadingText: "Preparing your garden...",
    updateTitle: "An update is available",
    updateMessage: "A new version of Lingterra is available. Update to enjoy the latest improvements.",
    updateOpenStore: "Open Google Play",
    updateLater: "Not now",
    percentValue: "{value}%",
    percentBelowOne: "<1%",
  },
} as const;

export { tr };

export type { Locale } from "../domain/models/locale";
import type { Locale } from "../domain/models/locale";

/**
 * Keys are pinned to the English dictionary rather than left as an open
 * Record, so a typo in a lookup fails the build instead of silently falling
 * back to the inline default and shipping the wrong language.
 */
export type Copy = {
  auth: Record<keyof typeof authEn, string>;
  onboarding: Record<keyof typeof onboardingEn, string>;
  home: Record<keyof typeof homeEn, string>;
  game: Record<keyof typeof practiceEn, string>;
  progress: Record<keyof typeof progressEn, string>;
  profile: Record<keyof typeof profileEn, string>;
  lessons: Record<keyof typeof lessonsEn, string>;
  system: Record<keyof typeof en.system, string>;
};

export const copyByLocale: Record<Locale, Copy> = {
  en: en as unknown as Copy,
  tr: tr as unknown as Copy,
};

const definitionCopy: Copy = {
  ...en,
  game: {
    ...en.game, instruction: "Choose the definition", modeLabel: "WORD → DEFINITION",
    modeLabelReversed: "DEFINITION → WORD", hubModePickWord: "Definition → word",
  },
  home: { ...en.home, wordDetailMeaning: "Definition" },
  progress: { ...en.progress, searchWordPlaceholder: "Search words or definitions..." },
};

export function studyCopy(locale: Locale, meaningLanguage: Locale): Copy {
  return meaningLanguage === "en" ? definitionCopy : copyByLocale[locale];
}
