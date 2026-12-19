import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { InfoButton } from "../components/InfoButton";
import { C } from "../theme/colors";
import { Copy } from "../i18n/en";
import { LevelCode } from "../domain/models/content";
import { S } from "./PracticeHubScreen.styles";
import { formatTemplate } from "../utils/formatters";

interface Props {
  copy: Copy;
  level: LevelCode;
  isExamPassed: boolean;
  showExamOptionCard: boolean;
  onStartExam: () => void;
}
export function PracticeHubExamOptions({ copy, level, isExamPassed, showExamOptionCard, onStartExam }: Props) {
  if (!showExamOptionCard) return null;
  const title = formatTemplate(copy.game.examCardTitle, { level });
  const a11yLabel = isExamPassed ? `${level} ${copy.game.examCardPassedTitle}` : `${level} ${copy.game.examCardTitle}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={({ pressed }) => [S.examSection, pressed && S.cardPressed]}
      onPress={onStartExam}
    >
      <View style={S.examHeaderRow}>
        <Text style={S.examEyebrow}>{level} · {isExamPassed ? "✓" : "60"}</Text>
        <InfoButton
          title={title}
          message="Seviyenin tamamından 60 soru sorulur. 50 doğruyla seviyeyi tamamlarsın; sınavı istediğin kadar tekrarlayabilirsin."
        />
      </View>
      <Text style={S.examTitle}>{title}</Text>
      <Text style={S.examSubtitle}>
        {isExamPassed ? copy.game.examCardPassedSubtitle : copy.game.examCardSubtitle}
      </Text>
      <View style={S.optionLink}>
        <Text style={S.optionLinkTxt}>
          {isExamPassed ? copy.game.examCardRetakeCta : copy.game.examCardCta}
        </Text>
        <Ionicons name="arrow-forward" size={16} color={C.attentionText} />
      </View>
    </Pressable>
  );
}

