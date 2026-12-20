import { Text, View } from "react-native";
import { Copy } from "../../../i18n/en";
import { formatTemplate } from "../../../utils/formatters";
import { S } from "../progressScreen.styles";

/**
 * Plain editorial figures separated by hairlines — no outer card or pastel circles.
 */
export function ProgressAnalyticsCard({ copy, accuracy, answered, streak }: {
  copy: Copy; accuracy: number; answered: number; streak: number;
}) {
  const accuracyValue = answered ? formatTemplate(copy.system.percentValue, { value: accuracy }) : "—";
  const tiles = [
    { id: "accuracy", value: accuracyValue, label: copy.progress.accuracyLabel },
    { id: "answers", value: String(answered), label: formatTemplate(copy.progress.answersLabel, { count: answered }) },
    { id: "streak", value: String(streak), label: copy.progress.dayStreakLabel },
  ];

  return (
    <View style={S.analyticsRow}>
      {tiles.map((tile, index) => (
        <View
          key={tile.id}
          accessible
          accessibilityLabel={`${tile.value} ${tile.label}`}
          style={[S.analyticsTile, index > 0 && S.analyticsDivider]}
        >
          <Text numberOfLines={1} adjustsFontSizeToFit style={S.analyticsValue}>{tile.value}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={S.analyticsLabel}>{tile.label}</Text>
          {tile.id === "accuracy" && answered > 0 && (
            <Text style={S.analyticsContext}>
              {formatTemplate(copy.progress.accuracyContext, { count: answered })}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}
