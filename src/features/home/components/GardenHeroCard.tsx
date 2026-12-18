import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { C } from "../../../theme/colors";
import { Copy } from "../../../i18n/en";
import { LevelCode } from "../../../domain/models/content";
import { PracticeState } from "../home.types";
import { createGardenHeroModel } from "../gardenHeroModel";
import { createGardenHeroCopy } from "../gardenHeroCopy";
import { SeedRing } from "../../../components/SeedRing";
import { fonts } from "../../../theme/typography";

interface Props {
  copy: Copy;
  level: LevelCode;
  streak?: number;
  unitNumber?: number;
  unitCount?: number;
  practiceState?: PracticeState;
  practiceCompletedCount?: number;
  practiceTargetCount?: number;
  dailyXpEarned?: number;
  dailyXpTarget?: number;
  isDailyCompleted?: boolean;
  isLevelFullyLearned?: boolean;
  onPress: () => void;
  onViewProgress?: () => void;
  onPracticeAgain?: () => void;
  onGoToPracticeHub?: () => void;
}

export function GardenHeroCard(props: Props) {
  const { copy, practiceState = "not_started", practiceCompletedCount = 0, practiceTargetCount = 20 } = props;
  const { onPress, onPracticeAgain } = props;
  const model = createGardenHeroModel({
    practiceState,
    isDailyCompleted: props.isDailyCompleted,
    isLevelFullyLearned: props.isLevelFullyLearned,
    onPress,
    onViewProgress: props.onViewProgress,
    onPracticeAgain,
    onGoToPracticeHub: props.onGoToPracticeHub,
  });
  const { isCompleted, isLevelDone, showPracticeAgain, onCtaPress } = model;
  const text = createGardenHeroCopy({
    copy, level: props.level, model,
    unitNumber: props.unitNumber ?? 1,
    unitCount: props.unitCount ?? 1,
    practiceTargetCount,
    dailyXpEarned: props.dailyXpEarned ?? 0,
    dailyXpTarget: props.dailyXpTarget ?? 0,
  });
  const completedCount = isCompleted ? practiceTargetCount : Math.min(practiceCompletedCount, practiceTargetCount);
  return (
    <View style={S.card}>
      {!isLevelDone && (
        <>
          <SeedRing completed={completedCount} target={practiceTargetCount} />
          <View style={S.divider} />
        </>
      )}

      <View style={S.body}>
        <Text style={S.eyebrow}>{text.eyebrow}</Text>
        <Text style={S.title}>{text.title}</Text>
        <Text style={S.subtitle}>{text.subtitle}</Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.ctaLabel}
          style={({ pressed }) => [S.cta, pressed && S.pressed]}
          onPress={onCtaPress}
        >
          <Ionicons name={isCompleted || isLevelDone ? "arrow-forward" : "play"} size={16} color={C.ink} />
          <Text numberOfLines={1} style={S.ctaText}>{text.ctaLabel}</Text>
        </Pressable>

        {showPracticeAgain && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.home.heroPracticeAgain}
            style={S.againButton}
            onPress={onPracticeAgain || onPress}
          >
            <Ionicons name="refresh" size={14} color={C.surface} />
            <Text style={S.againText}>{copy.home.heroPracticeAgain}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  card: {
    backgroundColor: C.attentionStrong,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    overflow: "hidden",
  },
  divider: { width: 1, alignSelf: "stretch", backgroundColor: "rgba(251, 247, 240, 0.3)" },
  body: { flex: 1, minWidth: 0, gap: 3 },
  eyebrow: { color: C.surface, fontFamily: fonts.bodyBold, fontSize: 11.5, letterSpacing: 0.8 },
  title: { color: C.surface, fontFamily: fonts.display, fontSize: 26, lineHeight: 30 },
  subtitle: { color: C.surface, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  cta: {
    minHeight: 44,
    marginTop: 6,
    paddingHorizontal: 16,
    borderRadius: 23,
    backgroundColor: C.surface,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  ctaText: { color: C.ink, fontFamily: fonts.bodyBold, fontSize: 15, flexShrink: 1 },
  againButton: { alignSelf: "flex-start", minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6 },
  againText: { color: C.surface, fontFamily: fonts.bodySemi, fontSize: 12.5 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
});
