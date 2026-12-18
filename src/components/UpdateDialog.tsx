import { Linking } from "react-native";
import { copyByLocale, Locale } from "../i18n/en";
import { AppDialog } from "./AppDialog";

const STORE_URL = "https://play.google.com/store/apps/details?id=com.lingterra.app";

export function UpdateDialog({ visible, locale, reduceMotion, onClose }: {
  visible: boolean; locale: Locale; reduceMotion?: boolean; onClose: () => void;
}) {
  const copy = copyByLocale[locale].system;
  function openStore() {
    onClose();
    void Linking.openURL(STORE_URL).catch(() => {});
  }
  return <AppDialog
    visible={visible}
    title={copy.updateTitle}
    message={copy.updateMessage}
    primaryAction={{ label: copy.updateOpenStore, onPress: openStore }}
    secondaryAction={{ label: copy.updateLater, onPress: onClose }}
    onRequestClose={onClose}
    reduceMotion={reduceMotion}
  />;
}
