import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { C } from "../../../theme/colors";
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

/** The four skills as one plain list: rows with dividers, no card per row. */
export function GardenProgressCard({ copy, skillProgress, practiceTargetCount = 20, onTilePress, onSkill }: Props) {
  const vocabSkill = skillProgress.find((s) => s.id === "skill_vocab");
  const vocabTag = vocabSkill && vocabSkill.percent > 0
    ? formatTemplate(copy.system.percentValue, { value: vocabSkill.percent })
    : `${practiceTargetCount} ${copy.home.wordCountSuffix}`;

  const rows: {
    id: "tile_vocab" | "speaking" | SkillMode;
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    tag?: string;
    tint: string;

  }[] = [
    {
      id: "tile_vocab",
      icon: "albums-outline",
      title: copy.home.vocabularyShort,
      tag: vocabTag,
      tint: C.attentionSoft,
    },
    {
      id: "grammar",
      icon: "create-outline",
      title: copy.home.grammar,
      tint: C.successSoft,
    },
    {
      id: "speaking",
      icon: "chatbubbles-outline",
      title: copy.home.speaking,
      tag: copy.home.soon,
      tint: C.rewardSoft,
    },
    {
      id: "listening",
      icon: "headset-outline",
      title: copy.home.listening,
      tint: C.disabledBg,
    },
  ];

  return (
    <View style={S.list}>
      {rows.map((row, index) => {
        const body = (
          <>
            <View style={[S.iconWrap, { backgroundColor: row.tint }]}>
              <Ionicons name={row.icon} size={20} color={C.primary} />
            </View>
            <Text numberOfLines={1} style={S.title}>{row.title}</Text>
            {row.tag ? <Text numberOfLines={1} style={S.tag}>{row.tag}</Text> : null}
            {row.id !== "speaking" && <Ionicons name="chevron-forward" size={18} color={C.muted} />}
          </>
        );
        const rowStyle = [S.row, index > 0 && S.divider];
        const id = row.id;
        if (id === "speaking") return <View accessible accessibilityState={{ disabled: true }} accessibilityLabel={row.title + ", " + row.tag} key={id} style={rowStyle}>{body}</View>;
        return (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            accessibilityLabel={row.tag ? `${row.title}, ${row.tag}` : row.title}
            style={({ pressed }) => [...rowStyle, pressed && S.rowPressed]}
            onPress={() => id === "tile_vocab" ? onTilePress?.() : onSkill(id)}
          >
            {body}
          </Pressable>
        );
      })}
    </View>
  );
}

const S = StyleSheet.create({
  list: {},
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 60,
    paddingVertical: 8,
  },
  divider: { borderTopWidth: 1, borderTopColor: C.line },
  rowPressed: { opacity: 0.7 },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { flex: 1, color: C.primary, fontFamily: fonts.display, fontSize: typeScale.card },
  soonText: { color: C.muted },
  tag: { color: C.muted, fontFamily: fonts.body, fontSize: typeScale.caption },
});
