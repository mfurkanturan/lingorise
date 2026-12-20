import { Ionicons } from "@expo/vector-icons";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { MeaningMatchQuestion } from "../../../domain/models/content";
import { canRevealEnglish } from "../../../domain/practice/questionForms";
import { Copy } from "../../../i18n/en";
import { C, radius, spacing } from "../../../theme/colors";
import { formatPartOfSpeech } from "../../../utils/formatters";
import { fonts } from "../../../theme/typography";

interface Props {
  copy: Copy;
  question: MeaningMatchQuestion;
  dynamicFontSize: number;
  isCompactScreen: boolean;
  submitted: boolean;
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
        style={({ pressed }) => [S.audioSpace, S.audioBtn, isSpeaking && S.audioBtnAct, pressed && S.audioBtnPre]}
        onPress={onToggleSpeech}
        accessibilityRole="button"
        accessibilityLabel={isSpeaking ? (copy.game.playingAudio) : (copy.game.listenTooltip)}
      >
        <Ionicons name={isSpeaking ? "volume-high" : "volume-medium"} size={19} color={isSpeaking ? C.white : C.primary} />
      </Pressable>
    </Animated.View>
  );
}

function promptLabels(question: MeaningMatchQuestion, copy: Copy) {
  const { game } = copy;
  if (question.mode === "FILL_BLANK") return [game.modeLabelBlank, game.instructionBlank];
  if (question.mode === "PICK_THE_WORD") return [game.modeLabelReversed, game.instructionReversed];
  return [game.modeLabel, game.instruction];
}

function PromptText({ question, submitted, copy, dynamicFontSize }: Pick<Props,
  "question" | "submitted" | "copy" | "dynamicFontSize">) {
  const blank = question.mode === "FILL_BLANK";
  const concealed = !canRevealEnglish(question, submitted);
  const text = blank ? question.prompt : question.word;
  const size = blank || (question.inEnglish && !canRevealEnglish(question, false)) ? 20 : dynamicFontSize;
  return (
    <View style={S.titleWrap}>
      <Text
        accessibilityLabel={blank ? text?.replace("____", copy.game.blankA11y) : text}
        style={[S.title, { fontSize: size, lineHeight: Math.round(size * 1.24) }]}
      >
        {text}
      </Text>
      {blank && <Text style={S.translation}>{question.exampleTranslation}</Text>}
      {question.phonetic && (
        <Text
          style={[S.pho, concealed && S.concealed]}
          accessibilityElementsHidden={concealed}
          importantForAccessibility={concealed ? "no-hide-descendants" : "auto"}
        >
          {question.phonetic}
        </Text>
      )}
    </View>
  );
}

export function WordPrompt({
  copy,
  question,
  dynamicFontSize,
  isCompactScreen,
  submitted,
  showHint,
  onToggleHint,
  isSpeaking,
  audioPulse,
  isMotionReduced,
  onToggleSpeech,
  audioError,
}: Props) {
  const posLabel = formatPartOfSpeech(question.partOfSpeech, question.inEnglish ? "en" : "tr");
  const [directionLabel, instructionText] = promptLabels(question, copy);
  const revealAudio = canRevealEnglish(question, submitted);

  return (
    <View style={[S.card, isCompactScreen && S.cardCompact]}>
      <View style={S.metaRow}>
        <View style={S.tagsRow}>
          <View style={S.dirBadge}>
            <Text style={S.dirText}>{directionLabel}</Text>
          </View>
          {posLabel ? <View style={S.posBadge}><Text style={S.posText}>{posLabel}</Text></View> : null}
        </View>
        {question.hint && !question.supported && (
          <HintToggle copy={copy} showHint={showHint} onToggleHint={onToggleHint} />
        )}
      </View>

      <View style={S.cntRow}>
        <PromptText question={question} submitted={submitted} copy={copy} dynamicFontSize={dynamicFontSize} />
        {revealAudio ? <AudioButton
          copy={copy}
          isSpeaking={isSpeaking}
          audioPulse={audioPulse}
          isMotionReduced={isMotionReduced}
          onToggleSpeech={onToggleSpeech}
        /> : <View accessible={false} style={S.audioSpace} />}
      </View>

      {audioError && (
        <View style={S.errBox}>
          <Ionicons name="volume-mute-outline" size={13} color={C.errorText} />
          <Text style={S.errTxt}>{copy.game.audioErrorToast}</Text>
        </View>
      )}

      {question.supported && !submitted && (
        <View style={S.hintBox}>
          {question.hint && <Text style={S.hintBoxTxt}>{question.hint}</Text>}
          <Text style={S.hintBoxTxt}>{question.exampleSentence}</Text>
        </View>
      )}
      {!question.supported && showHint && question.hint && (
        <View style={S.hintBox}>
          <Text style={S.hintBoxTxt}>{question.hint}</Text>
          <Text style={S.hintPen}>({copy.game.hintPenaltyNotice})</Text>
        </View>
      )}

      <View style={S.div} />
      <View style={S.instRow}>
        <Text style={S.instTxt}>{instructionText}</Text>
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  card: {
    paddingVertical: 8,
    gap: 4,
  },
  cardCompact: { paddingVertical: 4 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tagsRow: { flexDirection: "row", flexWrap: "wrap", flexShrink: 1, gap: 8, alignItems: "center" },
  dirBadge: {},
  dirText: { color: C.attentionText, fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 0.6 },
  posBadge: {},
  posText: { color: C.muted, fontFamily: fonts.bodyMedium, fontSize: 12 },
  hintBtn: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: C.canvas, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.xs, borderWidth: 1, borderColor: C.line },
  hintTxt: { color: C.muted, fontFamily: fonts.bodyBold, fontSize: 10.5 },
  hintTxtAct: { color: C.rewardText },
  cntRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, marginTop: 4 },
  titleWrap: { flex: 1 },
  title: { color: C.ink, fontFamily: fonts.display, letterSpacing: -0.5 },
  translation: { color: C.ink, fontFamily: fonts.bodyMedium, fontSize: 15, marginTop: 6 },
  pho: { color: C.muted, fontSize: 12, fontStyle: "italic", marginTop: 1 },
  concealed: { opacity: 0 },
  audioSpace: { width: 44, height: 44 },
  audioBtn: {
    borderRadius: 22, backgroundColor: C.primarySoft, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: C.primaryBorder,
  },
  audioBtnAct: { backgroundColor: C.primary, borderColor: C.primary },
  audioBtnPre: { opacity: 0.8, transform: [{ scale: 0.95 }] },
  errBox: {
    flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: C.errorSoft,
    padding: 6, borderRadius: radius.xs, marginTop: 6, borderWidth: 1, borderColor: C.errorBorder,
  },
  errTxt: { color: C.errorText, fontSize: 11, fontWeight: "600", flex: 1 },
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
