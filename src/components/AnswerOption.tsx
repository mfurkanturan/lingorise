import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, TextStyle, View, ViewStyle } from "react-native";
import { C, spacing } from "../theme/colors";
import { fonts } from "../theme/typography";

type Props = {
  label: string;
  selected: boolean;
  submitted?: boolean;
  isCorrectOption?: boolean;
  disabled?: boolean;
  reduceMotion?: boolean;
  selectedSuffix?: string;
  correctSuffix?: string;
  wrongSuffix?: string;
  revealedSuffix?: string;
  accessibilityHint?: string;
  onPress: () => void;
};

type OptionState = "idle" | "selected" | "correct" | "wrong" | "revealed" | "muted";

function optionState(selected: boolean, submitted: boolean, isCorrectOption: boolean): OptionState {
  if (!submitted) return selected ? "selected" : "idle";
  if (selected) return isCorrectOption ? "correct" : "wrong";
  return isCorrectOption ? "revealed" : "muted";
}

function a11yLabelFor(state: OptionState, props: Props): string {
  const suffixes: Record<OptionState, string> = {
    idle: "",
    selected: props.selectedSuffix ?? ", seçildi",
    correct: props.correctSuffix ?? ", doğru cevap",
    wrong: props.wrongSuffix ?? ", yanlış seçim",
    revealed: props.revealedSuffix ?? ", doğru karşılık bu seçenekti",
    muted: "",
  };
  return `${props.label}${suffixes[state]}`;
}

function useSelectBounce(selected: boolean, submitted: boolean, reduceMotion: boolean) {
  const selectScale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduceMotion) { selectScale.setValue(1); return; }
    if (selected && !submitted) {
      selectScale.setValue(0.97);
      Animated.spring(selectScale, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
    }
  }, [selected, submitted, reduceMotion, selectScale]);
  return selectScale;
}

function OptionIndicator({ state }: { state: OptionState }) {
  if (state === "correct" || state === "revealed") {
    return <Ionicons name="checkmark-circle" size={22} color={C.successText} />;
  }
  if (state === "wrong") return <Ionicons name="close-circle" size={22} color={C.attentionText} />;
  if (state === "selected") return <View style={S.radSel}><View style={S.dot} /></View>;
  return <View style={S.rad} />;
}

export function AnswerOption(props: Props) {
  const { label, selected, submitted = false, isCorrectOption = false, disabled = false, onPress } = props;
  const { reduceMotion = false, accessibilityHint = "Cevap seçeneği" } = props;
  const state = optionState(selected, submitted, isCorrectOption);
  const selectScale = useSelectBounce(selected, submitted, reduceMotion);

  return (
    <Animated.View style={!reduceMotion ? { transform: [{ scale: selectScale }] } : undefined}>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ selected, disabled }}
        accessibilityLabel={a11yLabelFor(state, props)}
        accessibilityHint={accessibilityHint}
        disabled={disabled}
        style={({ pressed }) => [S.opt, OPTION_STYLE[state], pressed && !disabled && S.optPre]}
        onPress={onPress}
      >
        <Text style={[S.lbl, LABEL_STYLE[state]]}>
          {label}
        </Text>
        <View style={S.ind}>
          <OptionIndicator state={state} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const S = StyleSheet.create({
  opt: { minHeight: 54, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  optPre: { backgroundColor: C.primarySubtle, transform: [{ scale: 0.99 }] },
  optSel: { backgroundColor: C.primarySubtle, borderColor: C.primary, borderWidth: 2 },
  optCor: { backgroundColor: C.successSoft, borderColor: C.success, borderWidth: 2 },
  optWro: { backgroundColor: C.attentionSoft, borderColor: C.attention, borderWidth: 2 },
  optRev: { backgroundColor: C.successSoft, borderColor: C.success, borderWidth: 1.5, borderStyle: "dashed" },
  optMut: { opacity: 0.45, backgroundColor: C.surface, borderColor: C.line },
  lbl: { flex: 1, color: C.ink, fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 22 },
  lblSel: { color: C.primary, fontFamily: fonts.bodyBold },
  lblCor: { color: C.successText, fontFamily: fonts.bodyBold },
  lblWro: { color: C.attentionText, fontFamily: fonts.bodyBold },
  lblMut: { color: C.muted },
  ind: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },
  rad: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.surface },
  radSel: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: C.primary, backgroundColor: C.primarySubtle, alignItems: "center", justifyContent: "center" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.primary },
});

const OPTION_STYLE: Record<OptionState, ViewStyle | null> = {
  idle: null, selected: S.optSel, correct: S.optCor, wrong: S.optWro, revealed: S.optRev, muted: S.optMut,
};

const LABEL_STYLE: Record<OptionState, TextStyle | null> = {
  idle: null, selected: S.lblSel, correct: S.lblCor, wrong: S.lblWro, revealed: S.lblCor, muted: S.lblMut,
};
