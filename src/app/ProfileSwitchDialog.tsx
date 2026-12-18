import { AppDialog } from "../components/AppDialog";
import { Copy } from "../i18n/en";
import { formatTemplate } from "../utils/formatters";
import { useProfileSwitch } from "./useProfileSwitch";

type ProfileSwitch = ReturnType<typeof useProfileSwitch>;

const FAILURE_COPY = {
  permission: "profileErrorPermission",
  connection: "profileErrorConnection",
  data: "profileErrorData",
  storage: "profileErrorUnknown",
  unknown: "profileErrorUnknown",
} as const;

/** The question or error that holds the profile switch: legacy progress, guest merge or a failure. */
export function ProfileSwitchDialog({ profileSwitch, copy }: { profileSwitch: ProfileSwitch; copy: Copy["profile"] }) {
  const { stage, comparison } = profileSwitch;

  if (stage === "legacy") {
    return <AppDialog visible title={copy.legacyProgressTitle} message={copy.legacyProgressMessage}
      primaryAction={{ label: copy.legacyProgressImport, onPress: () => { void profileSwitch.chooseLegacy(true); } }}
      secondaryAction={{ label: copy.legacyProgressKeep, onPress: () => { void profileSwitch.chooseLegacy(false); } }}
      onRequestClose={() => {}} />;
  }
  if (stage === "choice") {
    return <AppDialog visible title={copy.guestMergeTitle}
      message={comparison ? formatTemplate(copy.guestMergeComparison, comparison) : copy.guestMergeQuestion}
      primaryAction={{ label: copy.guestMergeConfirm, onPress: () => { void profileSwitch.chooseAccount("merge"); } }}
      secondaryAction={{ label: copy.guestMergeUseAccount, onPress: () => { void profileSwitch.chooseAccount("account"); } }}
      onRequestClose={() => {}} />;
  }
  return <AppDialog visible={stage === "error"} title={copy.profileErrorTitle} message={copy[FAILURE_COPY[profileSwitch.failure]]}
    primaryAction={{ label: copy.profileErrorRetry, onPress: profileSwitch.retry }}
    secondaryAction={profileSwitch.hasAccount
      ? { label: copy.profileErrorSignOut, onPress: () => { void profileSwitch.signOutToGuest(); } }
      : undefined}
    onRequestClose={() => {}} />;
}
