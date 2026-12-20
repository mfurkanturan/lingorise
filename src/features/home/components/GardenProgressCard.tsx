import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { C, radius } from "../../../theme/colors";
import { Copy } from "../../../i18n/en";
import { SkillProgress } from "../home.types";
import { fonts, typeScale } from "../../../theme/typography";
import { formatTemplate } from "../../../utils/formatters";
import type { SkillMode } from "../../../domain/models/lessons";

interface Props {
  onSkill: (mode: SkillMode) => void;
  copy: Copy;
  skillProgress: SkillProgress[];
  practiceTargetCount?: number;
  onTilePress?: () => void;
}

type TileItem = {
  id: "tile_vocab" | "speaking" | SkillMode;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  tag?: string;
  tint: string;
};

function SkillTile({ tile, onPress }: { tile: TileItem; onPress: () => void }) {
  const disabled = tile.id === "speaking";
  const body = (
    <>
      <View style={S.tileTop}>
        <View style={[S.iconWrap, { backgroundColor: tile.tint }]}>
          <Ionicons name={tile.icon} size={19} color={C.primary} />
        </View>
        {!disabled && <Ionicons name="chevron-forward" size={16} color={C.muted} />}
      </View>
      <View style={S.tileCopy}>
        <Text numberOfLines={1} style={[S.title, disabled && S.soonText]}>{tile.title}</Text>
        {tile.tag ? <Text numberOfLines={1} style={S.tag}>{tile.tag}</Text> : null}
      </View>
    </>
  );
  if (disabled) {
    return (
      <View accessible accessibilityState={{ disabled: true }}
        accessibilityLabel={`${tile.title}, ${tile.tag}`} style={[S.tile, S.tileDisabled]}>
        {body}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button"
      accessibilityLabel={tile.tag ? `${tile.title}, ${tile.tag}` : tile.title}
      style={({ pressed }) => [S.tile, pressed && S.tilePressed]} onPress={onPress}>
      {body}
    </Pressable>
  );
}

/** The four skills arranged in an explicit 2x2 tactile tile grid. */
export function GardenProgressCard({ copy, skillProgress, practiceTargetCount = 20, onTilePress, onSkill }: Props) {
  const vocabSkill = skillProgress.find((s) => s.id === "skill_vocab");
  const vocabTag = vocabSkill && vocabSkill.percent > 0
    ? formatTemplate(copy.system.percentValue, { value: vocabSkill.percent })
    : `${practiceTargetCount} ${formatTemplate(copy.home.wordCountSuffix, { count: practiceTargetCount })}`;

  const topRow: TileItem[] = [
    { id: "tile_vocab", icon: "albums-outline", title: copy.home.vocabularyShort, tag: vocabTag, tint: C.attentionSoft },
    { id: "grammar", icon: "create-outline", title: copy.home.grammar, tint: C.successSoft },
  ];
  const bottomRow: TileItem[] = [
    { id: "listening", icon: "headset-outline", title: copy.home.listening, tint: C.canvasWarm },
    { id: "speaking", icon: "chatbubbles-outline", title: copy.home.speaking, tag: copy.home.soon, tint: C.rewardSoft },
  ];
  const press = (tile: TileItem) => () => tile.id === "tile_vocab" ? onTilePress?.() : onSkill(tile.id as SkillMode);

  return (
    <View style={S.grid}>
      <View style={S.row}>{topRow.map(tile => <SkillTile key={tile.id} tile={tile} onPress={press(tile)} />)}</View>
      <View style={S.row}>{bottomRow.map(tile => <SkillTile key={tile.id} tile={tile} onPress={press(tile)} />)}</View>
    </View>
  );
}

const S = StyleSheet.create({
  grid: { gap: 10 },
  row: { flexDirection: "row", gap: 10 },
  tile: {
    flex: 1, minHeight: 98, padding: 13, borderRadius: radius.md,
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, justifyContent: "space-between", gap: 8,
  },
  tileDisabled: { backgroundColor: C.canvas, borderStyle: "dashed" },
  tilePressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  tileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  tileCopy: { gap: 1 },
  iconWrap: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { color: C.primary, fontFamily: fonts.displaySemi, fontSize: typeScale.card },
  soonText: { color: C.muted },
  tag: { color: C.muted, fontFamily: fonts.body, fontSize: 12 },
});
