import { Pressable, Text, View } from "react-native";
import { InfoButton } from "../components/InfoButton";
import { S } from "./PracticeHubScreen.styles";
import { Copy } from "../i18n/en";
import { formatTemplate } from "../utils/formatters";

export type SessionSize = 5 | 10 | 20 | 30;
const SESSION_SIZES: SessionSize[] = [5, 10, 20, 30];

interface Props {
  copy: Copy;
  practiceSessionSize: SessionSize;
  onPracticeSessionSizeChange: (size: SessionSize) => void;
  /** True for Turkish → English, false for English → Turkish. */
  reverseMode: boolean;
  onReverseModeChange: (reverse: boolean) => void;
}

/**
 * Quiet session length and direction controls directly on the canvas.
 */
export function PracticeHubSettings({
  copy, practiceSessionSize, onPracticeSessionSizeChange, reverseMode, onReverseModeChange,
}: Props) {
  return (
    <View style={S.settingsSection}>
      <View style={S.settingRow}>
        <View style={S.settingHead}>
          <Text style={S.settingTitle}>{copy.game.hubSessionLength}</Text>
          <Text style={S.settingHint}>
            {formatTemplate(copy.game.hubSessionLengthHint, { count: practiceSessionSize })}
          </Text>
        </View>
        <View style={S.segment}>
          {SESSION_SIZES.map((size) => (
            <Pressable
              key={size}
              accessibilityRole="button"
              accessibilityLabel={formatTemplate(copy.game.hubSessionSizeOption, { count: size })}
              accessibilityState={{ selected: practiceSessionSize === size }}
              onPress={() => onPracticeSessionSizeChange(size)}
              style={[S.segmentItem, practiceSessionSize === size && S.segmentItemActive]}
            >
              <Text style={[S.segmentText, practiceSessionSize === size && S.segmentTextActive]}>{size}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[S.settingRow, S.settingRowDivider]}>
        <View style={S.settingHead}>
          <View style={S.settingTitleRow}>
            <Text style={S.settingTitle}>{copy.game.hubDirection}</Text>
            <InfoButton
              title={copy.game.hubDirection}
              message="İngilizce → Türkçe anlam tanımayı güçlendirir. Türkçe → İngilizce ise kelimeyi aktif olarak hatırlayıp kullanmana yardımcı olur."
            />
          </View>
          <Text style={S.settingHint}>{copy.game.hubDirectionHint}</Text>
        </View>
        <View style={S.segment}>
          {[false, true].map((reverse) => (
            <Pressable
              key={String(reverse)}
              accessibilityRole="button"
              accessibilityState={{ selected: reverseMode === reverse }}
              style={[S.segmentItem, reverseMode === reverse && S.segmentItemActive]}
              onPress={() => onReverseModeChange(reverse)}
            >
              <Text numberOfLines={1} style={[S.segmentText, reverseMode === reverse && S.segmentTextActive]}>
                {reverse ? copy.game.hubModePickWord : copy.game.hubModePickMeaning}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}
