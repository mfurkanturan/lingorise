import { Alert, Platform } from "react-native";
import { errorDetail } from "../../../domain/account/errorDetails";
import { PartialAccountDeletionError } from "../../../application/account";
import { Copy } from "../../../i18n/en";

export function useAccountDeletion({ copy, deleteAccount, onLoggedOut, setBusy }: {
  copy: Copy; deleteAccount: () => Promise<void>; onLoggedOut?: () => void; setBusy: (busy: boolean) => void;
}) {
  const handleDeleteAccount = () => {
    const confirmMsg =
      copy.profile.deleteAccountConfirm;

    if (Platform.OS === "web") {
      if (window.confirm(confirmMsg)) {
        void executeDelete();
      }
    } else {
      Alert.alert(copy.profile.deleteAccountBtn, confirmMsg, [
        { text: copy.profile.deleteAccountCancel, style: "cancel" },
        {
          text: copy.profile.deleteAccountAction,
          style: "destructive",
          onPress: () => void executeDelete(),
        },
      ]);
    }
  };

  const executeDelete = async () => {
    try {
      setBusy(true);
      await deleteAccount();
      if (onLoggedOut) onLoggedOut();
    } catch (e) {
      // A PartialAccountDeletionError means the user's data is already gone
      // — only the Auth credential remains — so the message must not imply
      // deletion never started (DATA-QA-004 / SEC-QA-003 / GLOBAL-QA-007).
      const isPartial = e instanceof PartialAccountDeletionError;
      const underlying = isPartial ? e.cause : e;
      if (errorDetail(underlying, "code") === "auth/requires-recent-login") {
        Alert.alert(
          copy.profile.deleteAccountReloginTitle,
          isPartial ? copy.profile.deleteAccountReloginPartial : copy.profile.deleteAccountReloginBefore
        );
      } else {
        Alert.alert(
          copy.profile.deleteAccountErrorTitle,
          isPartial ? copy.profile.deleteAccountPartial : copy.profile.deleteAccountFailed
        );
      }
    } finally {
      setBusy(false);
    }
  };

  return handleDeleteAccount;
}
