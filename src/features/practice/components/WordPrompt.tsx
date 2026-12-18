import { Ionicons } from "@expo/vector-icons";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { MeaningMatchQuestion } from "../../../domain/models/content";
import { Copy } from "../../../i18n/en";
import { C, radius, spacing } from "../../../theme/colors";
import { formatPartOfSpeech } from "../../../utils/formatters";
import { fonts } from "../../../theme/typography";

interface Props {
  copy: Copy;
  question: MeaningMatchQuestion;
  dynamicFontSize: number;
  isCompactScreen: boolean;
  showHint: boolean;
  onToggleHint: () => void;
  isSpeaking: boolean;
  audioPulse: Animated.Value;
  isMotionReduced: boolean;
  onToggleSpeech: () => void;
  audioError: boolean;
}

function HintToggle({ copy, showHint, onToggleHint }: Pick<Props, "copy" | "showHint" | "onToggleHint">) {
  const label = showHint ? (copy.game.hintActive) : (copy.game.hint);
  return (
    <Pressable
      style={S.hintBtn}
      onPress={onToggleHint}
      accessibilityRole="button"
      accessibilityLabel={label}
      // The visible chip is ~18dp tall — well below platform touch-target
      // guidance (A11Y-QA-002 / GLOBAL-QA-025). hitSlop expands the
      // tappable area without enlarging the compact visual chip.
      hitSlop={{ top: 14, bottom: 14, left: 10, right: 10 }}
    >
      <Ionicons name="bulb-outline" size={13} color={showHint ? C.rewardText : C.muted} />
      <Text style={[S.hintTxt, showHint && S.hintTxtAct]}>{label}</Text>
    </Pressable>
  );
}

type AudioButtonProps = Pick<Props, "copy" | "isSpeaking" | "audioPulse" | "isMotionReduced" | "onToggleSpeech">;

function AudioButton({ copy, isSpeaking, audioPulse, isMotionReduced, onToggleSpeech }: AudioButtonProps) {
  return (
    <Animated.View style={!isMotionReduced && isSpeaking ? { transform: [{ scale: audioPulse }] } : undefined}>
      <Pressable
        style={({ pressed }) => [S.audioBtn, isSpeaking && S.audioBtnAct, pressed && S.audioBtnPre]}
        onPress={onToggleSpeech}
        accessibilityRole="button"
        accessibilityLabel={isSpeaking ? (copy.game.playingAudio) : (copy.game.listenTooltip)}
      >
        <Ionicons name={isSpeaking ? "volume-high" : "volume-medium"} size={19} color={isSpeaking ? C.white : C.primary} />
      </Pressable>
    </Animated.View>
  );
}

export function WordPrompt({
  copy,
  question,
  dynamicFontSize,
  isCompactScreen,
  showHint,
  onToggleHint,
  isSpeaking,
  audioPulse,
  isMotionReduced,
  onToggleSpeech,
  audioError,
}: Props) {
  const wordPrompt = question.word || question.prompt || "";
  const posLabel = formatPartOfSpeech(question.partOfSpeech, "tr");
  const isReversed = question.mode === "PICK_THE_WORD";
  const directionLabel = isReversed
    ? copy.game.modeLabelReversed
    : copy.game.modeLabel;
  const instructionText = isReversed
    ? copy.game.instructionReversed
    : copy.game.instruction;

  return (
    <View style={[S.card, isCompactScreen && S.cardCompact]}>
      <View style={S.metaRow}>
        <View style={S.tagsRow}>
          <View style={S.dirBadge}>
            <Text style={S.dirText}>{directionLabel}</Text>
          </View>
          {posLabel ? <View style={S.posBadge}><Text style={S.posText}>{posLabel}</Text></View> : null}
        </View>
        {question.hint && <HintToggle copy={copy} showHint={showHint} onToggleHint={onToggleHint} />}
      </View>

      <View style={S.cntRow}>
        <View style={S.titleWrap}>
          {/*
            Was numberOfLines={1} + adjustsFontSizeToFit — shrinks this word,
            the single most important text in the app's core interaction, to
            fit one line, actively resisting the learner's system font-scale
            setting instead of respecting it (A11Y-QA-001 / GLOBAL-QA-015).
            Wrapping to a second line instead lets the text render at the
            learner's actual requested size; a rare very-long word wraps
            rather than becoming illegible.
          */}
          <Text
            style={[S.title, { fontSize: dynamicFontSize, lineHeight: Math.round(dynamicFontSize * 1.14) }]}
            numberOfLines={2}
          >
            {wordPrompt}
          </Text>
          {question.phonetic && <Text style={S.pho}>{question.phonetic}</Text>}
        </View>
        <AudioButton
          copy={copy}
          isSpeaking={isSpeaking}
          audioPulse={audioPulse}
          isMotionReduced={isMotionReduced}
          onToggleSpeech={onToggleSpeech}
        />
      </View>

      {audioError && (
        <View style={S.errBox}>
          <Ionicons name="volume-mute-outline" size={13} color={C.attentionText} />
          <Text style={S.errTxt}>{copy.game.audioErrorToast}</Text>
        </View>
      )}

      {showHint && question.hint && (
        <View style={S.hintBox}>
          <Text style={S.hintBoxTxt}>{question.hint}</Text>
          <Text style={S.hintPen}>({copy.game.hintPenaltyNotice})</Text>
        </View>
      )}

      <View style={S.div} />
      <View style={S.instRow}>
        <Ionicons name="help-circle-outline" size={13.5} color={C.muted} />
        <Text style={S.instTxt}>{instructionText}</Text>
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  card: { backgroundColor: C.surface, borderRadius: 12, padding: spacing.lg, borderWidth: 1, borderColor: C.line },
  cardCompact: { padding: spacing.md },
  metaRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tagsRow: { flexDirection: "row", flexWrap: "wrap", flexShrink: 1, gap: 5, alignItems: "center" },
  dirBadge: {
    backgroundColor: C.attentionSoft, paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.xs,
    borderWidth: 1, borderColor: C.attentionBorder,
  },
  dirText: { color: C.attentionText, fontFamily: fonts.bodyBold, fontSize: 10, letterSpacing: 0.4 },
  posBadge: { backgroundColor: C.primarySoft, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.xs },
  posText: { color: C.primary, fontFamily: fonts.bodyBold, fontSize: 10 },
  hintBtn: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: C.canvas, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.xs, borderWidth: 1, borderColor: C.line },
  hintTxt: { color: C.muted, fontFamily: fonts.bodyBold, fontSize: 10.5 },
  hintTxtAct: { color: C.rewardText },
  cntRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, marginTop: 4 },
  titleWrap: { flex: 1 },
  title: { color: C.ink, fontFamily: fonts.bodyExtraBold, letterSpacing: -0.5 },
  pho: { color: C.muted, fontSize: 12, fontStyle: "italic", marginTop: 1 },
  audioBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primarySoft, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: C.primaryBorder },
  audioBtnAct: { backgroundColor: C.primary, borderColor: C.primary },
  audioBtnPre: { opacity: 0.8, transform: [{ scale: 0.95 }] },
  errBox: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: C.attentionSoft, padding: 6, borderRadius: radius.xs, marginTop: 6 },
  errTxt: { color: C.attentionText, fontSize: 11, fontWeight: "600", flex: 1 },
  hintBox: {
    backgroundColor: C.rewardSoft, padding: 8, borderRadius: radius.xs, marginTop: 6, borderWidth: 1,
    borderColor: C.rewardBorder,
  },
  hintBoxTxt: { color: C.rewardText, fontSize: 12, fontWeight: "600" },
  hintPen: { color: C.rewardText, fontSize: 10, fontWeight: "700", marginTop: 2 },
  div: { height: 1, backgroundColor: C.lineSoft, marginVertical: 8 },
  instRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  instTxt: { color: C.muted, fontFamily: fonts.bodySemi, fontSize: 13, flex: 1 },
});
