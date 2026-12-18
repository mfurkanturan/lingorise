import { authTr } from "./auth";
import { homeTr } from "./home";
import { lessonsTr } from "./lessons";
import { onboardingTr } from "./onboarding";
import { practiceTr } from "./practice";
import { progressTr } from "./progress";
import { profileTr } from "./profile";

export const tr = {
  auth: authTr,
  onboarding: onboardingTr,
  home: homeTr,
  game: practiceTr,
  progress: progressTr,
  profile: profileTr,
  lessons: lessonsTr,
  system: {
    errorBoundaryTitle: "Bir şeyler beklenmedik şekilde gelişti",
    errorBoundarySubtitle: "Bahçen güvende. Uygulamayı yeniden başlatarak kaldığın yerden devam edebilirsin.",
    errorBoundaryRestart: "Uygulamayı Yeniden Başlat",
    loadingText: "Bahçen hazırlanıyor...",
    updateTitle: "Yeni güncelleme var",
    updateMessage: "Lingterra’nın yeni sürümü hazır. Yenilikleri görmek için uygulamayı güncelleyebilirsin.",
    updateOpenStore: "Google Play’e git",
    updateLater: "Daha sonra",
    percentValue: "%{value}",
    percentBelowOne: "<%1",
  },
} as const;

