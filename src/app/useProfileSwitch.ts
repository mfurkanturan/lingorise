import { useEffect, useSyncExternalStore } from "react";
import { ProfileSwitch, ProfileSwitchState } from "../application/profileSwitch";
import { useApplication } from "../context/ApplicationContext";

const UNAVAILABLE: ProfileSwitchState = { stage: "error", profile: "", failure: "storage", comparison: null, hasAccount: false };
const noop = () => () => {};

/** The application's profile switch, bound to React. */
export function useProfileSwitch() {
  const profileSwitch: ProfileSwitch | null = useApplication().profileSwitch;
  useEffect(() => profileSwitch?.start(), [profileSwitch]);
  const state = useSyncExternalStore(profileSwitch?.subscribe ?? noop, () => profileSwitch?.getState() ?? UNAVAILABLE);
  return {
    ...state,
    retry: () => profileSwitch?.retry(),
    chooseLegacy: (importAsGuest: boolean) => profileSwitch?.chooseLegacy(importAsGuest) ?? Promise.resolve(),
    chooseAccount: (choice: "merge" | "account") => profileSwitch?.chooseAccount(choice) ?? Promise.resolve(),
    signOutToGuest: () => profileSwitch?.signOutToGuest() ?? Promise.resolve(),
  };
}
