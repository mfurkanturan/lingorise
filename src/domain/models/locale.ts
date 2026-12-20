export type Locale = "tr" | "en";

/** Older profiles and independently merged settings can pair a Turkish interface with English definitions. */
export function displayLocale(profile: { locale: Locale; meaningLanguage: Locale }): Locale {
  return profile.meaningLanguage === "en" ? "en" : profile.locale;
}
