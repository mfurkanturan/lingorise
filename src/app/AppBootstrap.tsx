import { displayLocale } from "../domain/models/locale";
import { latestPracticeDate } from "../domain/notifications/dailyReminders";
import { useEffect, useState } from "react";
import { Fraunces_600SemiBold, Fraunces_700Bold, useFonts } from "@expo-google-fonts/fraunces";
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from "@expo-google-fonts/manrope";
import { ActivityIndicator, Linking, NativeModules, Platform, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { createApplication } from "../application/createApplication";
import { ErrorBoundary } from "../components/ErrorBoundary";
import { UpdateDialog } from "../components/UpdateDialog";
import { allQuestions, CONTENT_VERSION } from "../content/questions";
import { ApplicationContext, useApplication } from "../context/ApplicationContext";
import { initAppCheck } from "../infrastructure/appCheck";
import { createDependencies } from "../infrastructure/createDependencies";
import { AuthScreen } from "../screens/AuthScreen";
import { useUserProgress } from "../state/useUserProgress";
import { C } from "../theme/colors";
import { AppNavigator } from "./AppNavigator";
import { ProfileSwitchDialog } from "./ProfileSwitchDialog";
import { useProfileSwitch } from "./useProfileSwitch";
import { copyByLocale } from "../i18n/en";

import { ToastProvider } from "../context/ToastContext";

// Runs once at bundle load, before any Firestore/Auth call this component
// tree can trigger — App Check must be attached before those calls happen,
// not from inside an effect that races the first auth-state callback.
initAppCheck();

export function AppBootstrap() {
  const [application] = useState(() => createApplication(createDependencies({
    en: copyByLocale.en.profile.notificationChannel, tr: copyByLocale.tr.profile.notificationChannel,
  }), allQuestions, CONTENT_VERSION));
  return <ApplicationContext.Provider value={application}><ApplicationRoot /></ApplicationContext.Provider>;
}

type DeepLinkTarget = "home" | "practice" | "progress" | "profile";

const APP_FONTS = {
  Fraunces_600SemiBold, Fraunces_700Bold,
  Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold,
};

function useDailyReminderSync(
  userProgress: ReturnType<typeof useUserProgress>,
  profileSwitch: ReturnType<typeof useProfileSwitch>,
) {
  const application = useApplication();
  const { notificationsEnabled, reminderHour } = userProgress.userData;
  const lastPracticeDate = latestPracticeDate(userProgress.userData);
  const { stage, profile } = profileSwitch;
  useEffect(() => {
    if (stage !== "ready") return;
    if (notificationsEnabled) {
      // Picker changes reschedule directly. Read the latest language on profile or schedule changes.
      const locale = displayLocale(application.progress.getSnapshot().userData);
      void application.reminders.scheduleDailyReminder(locale, false, reminderHour, lastPracticeDate);
    } else {
      void application.reminders.cancelDailyReminder();
    }
  }, [application, stage, profile, notificationsEnabled, reminderHour, lastPracticeDate]);
}

function useUpdateAvailability() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "android" || !NativeModules.LingterraUpdateCheck) return;
    let active = true;
    NativeModules.LingterraUpdateCheck.isUpdateAvailable()
      .then((available: boolean) => { if (active) setUpdateAvailable(available); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return { updateAvailable, dismissUpdate: () => setUpdateAvailable(false) };
}

function useDeepLinkTarget() {
  const [deepLinkTarget, setDeepLinkTarget] = useState<DeepLinkTarget | null>(null);
  useEffect(() => {
    const applyUrl = (url: string | null | undefined) => {
      if (!url) return;
      const path = url.replace(/^(lingterra|lingorise):\/\//, "").split(/[/?#]/)[0];
      if (path === "practice" || path === "progress" || path === "profile" || path === "home") setDeepLinkTarget(path);
    };
    Linking.getInitialURL().then(applyUrl);
    const subscription = Linking.addEventListener("url", ({ url }) => applyUrl(url));
    return () => subscription.remove();
  }, []);
  return { deepLinkTarget, clearDeepLinkTarget: () => setDeepLinkTarget(null) };
}

/**
 * Only the first load is waited for. Every level's bundled questions are in the catalogue from the
 * start, so a later level change loads in the background and keeps the navigator, and the screen
 * the learner is on, mounted.
 */
function useCatalogueReady(userProgress: ReturnType<typeof useUserProgress>) {
  const application = useApplication();
  const [catalogueReady, setCatalogueReady] = useState(false);
  useEffect(() => {
    if (!userProgress.isHydrated) return;
    let mounted = true;
    application.loadCatalogue(userProgress.userData.level)
      .catch(() => {})
      .finally(() => { if (mounted) setCatalogueReady(true); });
    return () => { mounted = false; };
  }, [application, userProgress.isHydrated, userProgress.userData.level]);
  return catalogueReady;
}

function ApplicationRoot() {
  const [showAuth, setShowAuth] = useState(false);
  const userProgress = useUserProgress(false);
  const profileSwitch = useProfileSwitch();
  useDailyReminderSync(userProgress, profileSwitch);
  const { updateAvailable, dismissUpdate } = useUpdateAvailability();
  const { deepLinkTarget, clearDeepLinkTarget } = useDeepLinkTarget();
  const catalogueReady = useCatalogueReady(userProgress);
  // A failed font load falls back to the system face rather than blocking the app.
  const [fontsLoaded, fontError] = useFonts(APP_FONTS);

  const copy = copyByLocale[displayLocale(userProgress.userData)];
  if (profileSwitch.stage !== "ready") {
    return <>
      <LoadingScreen text={copy.profile.profilePreparing} />
      <ProfileSwitchDialog profileSwitch={profileSwitch} copy={copy.profile} />
    </>;
  }

  if (showAuth) {
    return (
      <ToastProvider>
        <AuthScreen
          locale={displayLocale(userProgress.userData)}
          onBack={() => setShowAuth(false)}
          onContinueAsGuest={() => setShowAuth(false)}
          onSuccess={() => setShowAuth(false)}
        />
      </ToastProvider>
    );
  }

  if (!userProgress.isHydrated || !catalogueReady || (!fontsLoaded && !fontError)) {
    return <LoadingScreen text={copy.profile.gardenPreparing} />;
  }

  const { onboardingCompleted, activeSession } = userProgress.userData;
  const showUpdate = updateAvailable && Boolean(onboardingCompleted) && !activeSession;

  return (
    <ErrorBoundary copy={copy.system}>
      <ToastProvider>
        <AppNavigator
          key={profileSwitch.profile}
          userProgress={userProgress}
          onAccountPress={() => setShowAuth(true)}
          deepLinkTarget={deepLinkTarget}
          onDeepLinkConsumed={clearDeepLinkTarget}
        />
        <UpdateDialog
          visible={showUpdate}
          locale={displayLocale(userProgress.userData)}
          onClose={dismissUpdate}
          reduceMotion={userProgress.userData.reduceMotion}
        />
      </ToastProvider>
    </ErrorBoundary>
  );
}

function LoadingScreen({ text }: { text: string }) {
  return (
    <SafeAreaView style={S.loadingSafe} edges={["top", "bottom"]}>
      <View style={S.loadingContainer}>
        <ActivityIndicator size="large" color={C.primary} />
        <Text style={S.loadingText}>{text}</Text>
      </View>
    </SafeAreaView>
  );
}

const S = StyleSheet.create({
  loadingSafe: { flex: 1, backgroundColor: C.canvas },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: { color: C.primary, fontSize: 15, fontWeight: "700" },
});
