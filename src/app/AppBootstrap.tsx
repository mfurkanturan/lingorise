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
  const [application] = useState(() => createApplication(createDependencies(), allQuestions, CONTENT_VERSION));
  return <ApplicationContext.Provider value={application}><ApplicationRoot /></ApplicationContext.Provider>;
}

function ApplicationRoot() {
  const application = useApplication();
  const [showAuth, setShowAuth] = useState(false);
  const [deepLinkTarget, setDeepLinkTarget] = useState<"home" | "practice" | "progress" | "profile" | null>(null);
  const [catalogueReady, setCatalogueReady] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const userProgress = useUserProgress(false);
  const profileSwitch = useProfileSwitch();
  const { notificationsEnabled, reminderHour, locale } = userProgress.userData;
  const lastPracticeDate = latestPracticeDate(userProgress.userData);
  useEffect(() => {
    if (profileSwitch.stage !== "ready") return;
    if (userProgress.userData.notificationsEnabled) {
      void application.reminders.scheduleDailyReminder(locale, false, reminderHour, lastPracticeDate);
    } else {
      void application.reminders.cancelDailyReminder();
    }
  }, [application, profileSwitch.stage, profileSwitch.profile, notificationsEnabled, reminderHour, locale, lastPracticeDate]);
  useEffect(() => {
    if (Platform.OS !== "android" || !NativeModules.LingterraUpdateCheck) return;
    let active = true;
    NativeModules.LingterraUpdateCheck.isUpdateAvailable()
      .then((available: boolean) => { if (active) setUpdateAvailable(available); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  // A failed font load falls back to the system face rather than blocking the app.
  const [fontsLoaded, fontError] = useFonts({ Fraunces_600SemiBold, Fraunces_700Bold, Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });

  useEffect(() => {
    if (!userProgress.isHydrated) return;
    setCatalogueReady(false);
    application.loadCatalogue(userProgress.userData.level)
      .finally(() => setCatalogueReady(true));
  }, [userProgress.isHydrated, userProgress.userData.level]);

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

  const copy = copyByLocale[userProgress.userData.locale];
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
          locale={userProgress.userData.locale}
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

  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppNavigator
          key={profileSwitch.profile}
          userProgress={userProgress}
          onAccountPress={() => setShowAuth(true)}
          deepLinkTarget={deepLinkTarget}
          onDeepLinkConsumed={() => setDeepLinkTarget(null)}
        />
        <UpdateDialog
          visible={updateAvailable && Boolean(userProgress.userData.onboardingCompleted) && !userProgress.userData.activeSession}
          locale={userProgress.userData.locale}
          onClose={() => setUpdateAvailable(false)}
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
