import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Brand } from "./Brand";
import { C } from "../theme/colors";
import { LevelCode } from "../domain/models/content";
import { copyByLocale, Locale } from "../i18n/en";

export interface GlobalTopBarProps {
  level: LevelCode;
  streak: number;
  locale: Locale;
  levelLabel: string;
  streakLabel: string;
  onLevelPress: () => void;
  onRefresh?: () => Promise<void>;
}

export function GlobalTopBar({
  level,
  streak,
  locale,
  levelLabel,
  streakLabel,
  onLevelPress,
}: GlobalTopBarProps) {
  const copy = copyByLocale[locale].home;

  return (
    <View style={S.hdr}>
      <View style={S.brandWrap}>
        <Brand size={25} />
      </View>

      <View style={S.actions}>
        {/* Compact Level Pill Badge: [A1 v] */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${levelLabel}: ${level}, ${streak} ${streakLabel}`}
          accessibilityHint={copy.levelPickerHint}
          style={({ pressed }) => [S.levelPill, pressed && S.btnPre]}
          onPress={onLevelPress}
        >
          <Text style={S.levelPillTxt} numberOfLines={1}>
            {level}
          </Text>
          <Ionicons name="chevron-down" size={14} color={C.primary} />
        </Pressable>

        {/* Notification Bell Outline Icon */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.levelAndNotificationsLabel}
          style={({ pressed }) => [S.bellBtn, pressed && S.btnPre]}
          onPress={onLevelPress}
        >
          <Ionicons name="notifications-outline" size={22} color={C.primary} />
        </Pressable>
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  hdr: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 8,
    paddingHorizontal: 16,
    paddingBottom: 6,
    backgroundColor: C.canvas,
    minHeight: 50,
    gap: 8,
  },
  brandWrap: {
    justifyContent: "center",
    flexShrink: 0,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 1,
    justifyContent: "flex-end",
  },
  btnPre: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },
  levelPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 18,
    gap: 4,
  },
  levelPillTxt: {
    color: C.primary,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  bellBtn: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 17,
    flexShrink: 0,
  },
});
