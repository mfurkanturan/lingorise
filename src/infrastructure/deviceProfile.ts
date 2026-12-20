import { newProfile } from "../domain/user/userDefaults";

export function deviceProfile() {
  try {
    return newProfile(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return newProfile("en");
  }
}
