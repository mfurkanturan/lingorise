import { LevelCode } from "../../domain/models/content";
import { Copy, Locale } from "../../i18n/en";

export interface ProfileScreenProps {
  copy: Copy;
  locale: Locale;
  meaningLanguage: Locale;
  onMeaningChange: (language: Locale) => void;
  level: LevelCode;
  xp: number;
  streak: number;
  unlockedBadges: string[];
  soundEnabled?: boolean;
  reduceMotion?: boolean;
  reminderHour?: number;
  onReminderHourChange?: (hour: number) => void;
  notificationsEnabled?: boolean;
  displayName?: string;
  avatarId?: string;
  onSoundToggle?: (enabled: boolean) => void;
  onReduceMotionToggle?: (reduced: boolean) => void;
  onNotificationToggle?: (enabled: boolean) => void;
  onDisplayNameChange?: (name: string) => void;
  onAvatarChange?: (avatarId: string) => void;
  onDataReset?: () => void | Promise<void>;
  /** Reloads user state from storage — used by the dev-only clock tool. */
  onRefresh?: () => void;
  onLocaleChange: (locale: Locale) => void;
  onChangeLevel: () => void;
  onBack: () => void;
  onAccountPress?: () => void;
  onTabPress?: (tab: "garden" | "practice" | "progress" | "profile") => void;
}
