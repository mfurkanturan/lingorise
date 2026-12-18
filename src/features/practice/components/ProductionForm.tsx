import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, TextInput, View } from "react-native";
import { PrimaryButton } from "../../../components/PrimaryButton";
import { WritingCheck, WritingTask } from "../../../domain/learning/writing";
import { Copy, Locale } from "../../../i18n/en";
import { C } from "../../../theme/colors";
import { S } from "../practice.styles";

interface Props {
  copy: Copy; locale: Locale; task: WritingTask; status: "offered" | "open";
  response: string; result: WritingCheck | null; saving: boolean; saveError: boolean;
  onStart: () => void; onSkip: () => void; onChange: (value: string) => void; onSubmit: () => void;
}

function writingChecks(copy: Copy, task: WritingTask, result: WritingCheck | null) {
  if (!result) return [];
  const { game } = copy;
  const targetFound = result.target === "found";
  const phraseFound = result.phrase === "found";
  const minWords = String(task.minWords);
  return [
    { ok: targetFound, label: targetFound ? game.writingTargetFound : game.writingTargetUnknown },
    ...(result.phrase
      ? [{ ok: phraseFound, label: phraseFound ? game.writingPhraseFound : game.writingPhraseUnknown }]
      : []),
    {
      ok: result.enoughWords,
      label: result.enoughWords ? game.writingLengthDone : game.writingLengthMissing.replace("{count}", minWords),
    },
    {
      ok: result.punctuation,
      label: result.punctuation ? game.writingPunctuationDone : game.writingPunctuationMissing,
    },
  ];
}

function WritingFeedback({ copy, task, result }: Pick<Props, "copy" | "task" | "result">) {
  if (!result) return null;
  return (
    <View style={S.productionFeedback} accessibilityLiveRegion="polite">
      <Text style={S.productionScore}>{copy.game.productionChecks}</Text>
      {writingChecks(copy, task, result).map((check) => <View key={check.label} style={S.productionCheckRow}>
        <Ionicons
          name={check.ok ? "checkmark-circle" : "information-circle-outline"}
          size={17}
          color={check.ok ? C.successText : C.attentionText}
        />
        <Text style={S.productionFeedbackText}>{check.label}</Text>
      </View>)}
    </View>
  );
}

type OpenFormProps = Omit<Props, "status" | "onStart" | "onSkip">;

function OpenWritingForm(props: OpenFormProps) {
  const { copy, locale, task, response, result, saving, saveError, onChange, onSubmit } = props;
  const { game } = copy;
  const instruction = game.productionInstruction
    .replace("{word}", task.target)
    .replace("{count}", String(task.minWords));
  return (
    <>
      <Text style={S.productionPrompt}>{task.instruction[locale]} {instruction}</Text>
      {task.requiredPhrase?.length
        ? <Text style={S.productionPrompt}>{game.productionPhrase.replace("{phrase}", task.requiredPhrase[0])}</Text>
        : null}
      <Text style={S.productionNote}>{game.writingExample}: {task.example}</Text>
      <TextInput accessibilityLabel={game.productionInputLabel} value={response} onChangeText={onChange}
        multiline maxLength={1000} placeholder={game.productionPlaceholder} placeholderTextColor={C.muted}
        style={S.productionInput} />
      <PrimaryButton label={game.productionCheck} disabled={!response.trim()} loading={saving} onPress={onSubmit} />
      {saveError && <Text accessibilityLiveRegion="polite" style={S.productionError}>{game.writingSaveError}</Text>}
      <WritingFeedback copy={copy} task={task} result={result} />
      <Text style={S.productionNote}>{game.productionCheckNote}</Text>
      <Text style={S.productionNote}>{game.writingLocalNote}</Text>
    </>
  );
}

export function ProductionForm(props: Props) {
  const { copy, status, onStart, onSkip } = props;
  return (
    <View style={S.productionBox}>
      <View style={S.productionHeading}>
        <View style={S.productionIcon}><Ionicons name="create-outline" size={19} color={C.successText} /></View>
        <Text accessibilityRole="header" style={S.productionTitle}>{copy.game.writingOfferTitle}</Text>
      </View>
      {status === "offered" ? (
        <>
          <Text style={S.productionPrompt}>{copy.game.writingOfferBody}</Text>
          <PrimaryButton label={copy.game.writingStart} onPress={onStart} />
        </>
      ) : (
        <OpenWritingForm {...props} />
      )}
      <Pressable accessibilityRole="button" onPress={onSkip} style={S.writingSkip}>
        <Text style={S.writingSkipText}>{copy.game.writingSkip}</Text>
      </Pressable>
    </View>
  );
}
