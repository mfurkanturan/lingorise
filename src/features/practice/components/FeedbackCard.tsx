import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { PrimaryButton } from "../../../components/PrimaryButton";
import { MeaningMatchQuestion } from "../../../domain/models/content";
import { Copy } from "../../../i18n/en";
import { C, radius, spacing } from "../../../theme/colors";
import { fonts } from "../../../theme/typography";
import { formatTemplate } from "../../../utils/formatters";
import { ReactNode } from "react";

interface Props {
  copy: Copy;
  question: MeaningMatchQuestion;
  isCorrect: boolean;
  correctAnswer: string;
  xpEarned: number;
  isLastQuestion?: boolean;
  onNext: () => void;
  nextDisabled?: boolean;
  onRetry?: () => void;
  children?: ReactNode;
  onCardLayout?: (event: LayoutChangeEvent) => void;
  onActionsLayout?: (event: LayoutChangeEvent) => void;
}

type HeaderProps = Pick<Props, "copy" | "isCorrect" | "xpEarned" | "correctAnswer">;

function FeedbackHeader({ copy, isCorrect, xpEarned, correctAnswer }: HeaderProps) {
  const iconColor = isCorrect ? C.successText : C.errorText;
  return (
    <View style={S.top}>
      <View style={[S.iconWrap, isCorrect ? S.iconCor : S.iconWro]}>
        <Ionicons name={isCorrect ? "checkmark-circle" : "close-circle"} size={24} color={iconColor} />
      </View>
      <View style={S.copy}>
        <Text style={[S.title, isCorrect ? S.titleCor : S.titleWro]}>
          {isCorrect ? (copy.game.correctTitle) : (copy.game.wrongTitle)}
        </Text>
        <Text style={S.sub}>
          {isCorrect
            ? formatTemplate(copy.game.feedbackXpEarned, { xp: xpEarned })
            : `${copy.game.revealedAnswer} "${correctAnswer}"`}
        </Text>
      </View>
    </View>
  );
}

function LearningNotes({ copy, question, isCorrect }: Pick<Props, "copy" | "question" | "isCorrect">) {
  if (!question.exampleSentence && !question.contextNote && !question.collocation) return null;
  return (
    <View style={S.learningBox}>
      {question.exampleSentence && (
        <View style={S.sentenceWrap}>
          <Text style={S.exampleTitle}>{copy.game.exampleSentence}</Text>
          <Text style={S.exampleEn}>{question.exampleSentence}</Text>
          {question.exampleTranslation && <Text style={S.exampleTr}>{question.exampleTranslation}</Text>}
        </View>
      )}
      {question.contextNote && !isCorrect && <Text style={S.contextNote}>💡 {question.contextNote}</Text>}
      {question.collocation && <Text style={S.collocation}>{copy.game.collocationLabel} {question.collocation}</Text>}
    </View>
  );
}

export function FeedbackCard(props: Props) {
  const { copy, question, isCorrect, correctAnswer, xpEarned, onNext, onRetry, children } = props;
  const { isLastQuestion = false, nextDisabled = false } = props;
  const nextLabel = isLastQuestion ? (copy.game.finishSession) : (copy.game.nextQuestion);

  return (
    <View onLayout={props.onCardLayout} style={[S.card, isCorrect ? S.cardCor : S.cardWro]}>
      <FeedbackHeader copy={copy} isCorrect={isCorrect} xpEarned={xpEarned} correctAnswer={correctAnswer} />
      <LearningNotes copy={copy} question={question} isCorrect={isCorrect} />

      {children}

      <View onLayout={props.onActionsLayout} style={S.btnRow}>
        {!isCorrect && onRetry && (
          <View style={S.btnFlex}>
            <PrimaryButton label={copy.game.retry} variant="secondary" onPress={onRetry} />
          </View>
        )}
        <View style={S.btnFlex}>
          <PrimaryButton label={nextLabel} onPress={onNext} disabled={nextDisabled} />
        </View>
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  card: { borderRadius: radius.md, padding: spacing.lg, borderWidth: 1.5, gap: 12 },
  cardCor: { backgroundColor: C.successSoft, borderColor: C.successBorder },
  cardWro: { backgroundColor: C.errorSoft, borderColor: C.errorBorder },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconWrap: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  iconCor: { backgroundColor: C.successSoft },
  iconWro: { backgroundColor: C.errorSoft },
  copy: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.display, fontSize: 17, lineHeight: 22 },
  titleCor: { color: C.successText },
  titleWro: { color: C.errorText },
  sub: { color: C.ink, fontSize: 13, fontWeight: "700", lineHeight: 18 },
  learningBox: {
    backgroundColor: "rgba(255,255,255,0.75)", padding: 10, borderRadius: radius.md,
    borderWidth: 1, borderColor: "rgba(0,0,0,0.06)", gap: 4,
  },
  sentenceWrap: { gap: 2 },
  exampleTitle: { color: C.muted, fontSize: 10.5, fontWeight: "800", letterSpacing: 0.5 },
  exampleEn: { color: C.ink, fontSize: 13, fontWeight: "700" },
  exampleTr: { color: C.muted, fontSize: 11.5, fontStyle: "italic" },
  contextNote: { color: C.ink, fontSize: 11.5, fontWeight: "600", marginTop: 2 },
  collocation: { color: C.ink, fontSize: 11.5, fontWeight: "700", marginTop: 6 },
  btnRow: { flexDirection: "row", gap: 10, marginTop: 2 },
  btnFlex: { flex: 1 },
});
