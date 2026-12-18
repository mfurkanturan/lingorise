import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PrimaryButton } from "../../../components/PrimaryButton";
import { Copy } from "../../../i18n/en";
import { C, radius } from "../../../theme/colors";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles image assets through require()
const mascot = require("../../../../assets/sprig-mascot.png");

interface Props {
  copy: Copy;
  selectedGoal?: number;
  onSelectGoal?: (minutes: number) => void;
  onNext: () => void;
  onSkip: () => void;
}

export function GoalStep({ copy, selectedGoal = 5, onSelectGoal, onNext, onSkip }: Props) {
  const [goal, setGoal] = useState<number>(selectedGoal);

  const goals = [
    {
      minutes: 2,
      title: copy.onboarding.goal2minTitle,
      desc: copy.onboarding.goal2minText,
      icon: "sunny-outline" as const,
    },
    {
      minutes: 5,
      title: copy.onboarding.goal5minTitle,
      desc: copy.onboarding.goal5minText,
      icon: "leaf-outline" as const,
    },
    {
      minutes: 10,
      title: copy.onboarding.goal10minTitle,
      desc: copy.onboarding.goal10minText,
      icon: "flower-outline" as const,
    },
    {
      minutes: 15,
      title: copy.onboarding.goal15minTitle,
      desc: copy.onboarding.goal15minText,
      icon: "earth-outline" as const,
    },
  ];

  const handlePick = (mins: number) => {
    setGoal(mins);
    if (onSelectGoal) onSelectGoal(mins);
  };

  return (
    <View style={S.container}>
      {/* Same brand mascot as step 1/4, scaled down so it doesn't compete
          with the goal list below (CD-003 continuity). */}
      <View style={S.gardenArt} accessible={false} importantForAccessibility="no">
        <Image source={mascot} style={S.mascot} resizeMode="contain" accessible={false} importantForAccessibility="no" />
      </View>

      <Text style={S.eyebrow}>
        {copy.onboarding.goalsKicker}
      </Text>
      <Text style={S.hero}>
        {copy.onboarding.dailyGoalTitle}
      </Text>
      <Text style={S.subtitle}>
        {copy.onboarding.dailyGoalSubtitle}
      </Text>

      <View style={S.goalList}>
        {goals.map((g) => {
          const isSelected = goal === g.minutes;
          return (
            <Pressable
              key={g.minutes}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={`${g.title}, ${g.desc}`}
              style={[S.goal, isSelected && S.goalSelected]}
              onPress={() => handlePick(g.minutes)}
            >
              <View style={[S.iconCircle, isSelected && S.iconCircleSelected]} accessible={false} importantForAccessibility="no">
                <Ionicons
                  name={g.icon}
                  size={24}
                  color={isSelected ? C.primary : C.muted}
                />
              </View>
              <View style={S.goalCopy}>
                <Text style={[S.goalTitle, isSelected && S.goalTitleSelected]}>
                  {g.title}
                </Text>
                <Text style={S.goalText}>{g.desc}</Text>
              </View>
              {isSelected && (
                <Ionicons name="checkmark-circle" size={22} color={C.primary} accessible={false} importantForAccessibility="no" />
              )}
            </Pressable>
          );
        })}
      </View>

      <View style={S.bottom}>
        <PrimaryButton
          label={copy.onboarding.chooseLevel}
          onPress={onNext}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.onboarding.skip}
          hitSlop={{ top: 8, bottom: 8, left: 12, right: 12 }}
          onPress={onSkip}
        >
          <Text style={S.skip}>{copy.onboarding.skip}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  container: { flex: 1 },
  gardenArt: {
    alignSelf: "center",
    width: 84,
    height: 84,
    borderRadius: 26,
    backgroundColor: C.canvasWarm,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  mascot: { width: 78, height: 78 },
  eyebrow: {
    color: C.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.5,
    marginTop: 10,
  },
  hero: {
    color: C.ink,
    fontSize: 27,
    lineHeight: 33,
    fontWeight: "800",
    letterSpacing: -0.3,
    marginTop: 6,
  },
  subtitle: {
    color: C.muted,
    fontSize: 14.5,
    lineHeight: 20,
    marginTop: 6,
  },
  goalList: { gap: 10, marginTop: 18 },
  goal: {
    backgroundColor: C.surface,
    borderRadius: radius.lg || 16,
    borderWidth: 1.5,
    borderColor: C.line,
    padding: 13,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  goalSelected: {
    borderColor: C.primary,
    backgroundColor: C.primarySoft,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: C.canvas,
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircleSelected: {
    backgroundColor: C.surface,
  },
  goalCopy: { flex: 1 },
  goalTitle: { color: C.ink, fontSize: 15, fontWeight: "700" },
  goalTitleSelected: { color: C.primary },
  goalText: { color: C.muted, marginTop: 2, fontSize: 12.5 },
  bottom: { gap: 8, marginTop: "auto", paddingTop: 20 },
  skip: { textAlign: "center", color: C.muted, fontWeight: "700", padding: 8 },
});

