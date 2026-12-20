import { useSpeakWord } from "../../../state/useSpeakWord";
import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { C, radius, spacing } from "../../../theme/colors";
import { fonts } from "../../../theme/typography";
import { Copy } from "../../../i18n/en";
import { RecommendedWordData } from "../home.types";

import { PrimaryButton } from "../../../components/PrimaryButton";
import { getTopicLabel } from "../topicLabel";

interface Props {
  copy: Copy;
  wordData: RecommendedWordData | null;
  visible: boolean;
  onPracticeWord: (wordData: RecommendedWordData) => void;
  onClose: () => void;
  reduceMotion?: boolean;
}

export function WordDetailModal({ copy, wordData, visible, onPracticeWord, onClose, reduceMotion }: Props) {
  const speakWord = useSpeakWord();

  if (!visible || !wordData) return null;

  const handleAudio = () => {
    speakWord(wordData.word, wordData.pronunciation);
  };

  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? "none" : "fade"} onRequestClose={onClose}>
      <View style={S.overlay}>
        <ScrollView style={S.card} contentContainerStyle={S.cardContent}>
          <View style={S.topRow}>
            <Text style={S.badgeTxt}>{wordData.level} · {getTopicLabel(copy, wordData.topic)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.home.wordDetailClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={S.closeBtn}
              onPress={onClose}
            >
              <Ionicons name="close" size={20} color={C.muted} />
            </Pressable>
          </View>

          <View style={S.wordRow}>
            <View style={S.wordInfo}>
              <Text style={S.word}>{wordData.word}</Text>
              {wordData.phonetic && <Text style={S.phonetic}>{wordData.phonetic}</Text>}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.home.wordDetailListen}
              style={({ pressed }) => [S.audioBtn, pressed && S.audioBtnPre]}
              onPress={handleAudio}
            >
              <Ionicons name="volume-medium" size={22} color={C.primary} />
            </Pressable>
          </View>

          <View style={S.meaningBox}>
            <Text style={S.meaningTitle}>{copy.home.wordDetailMeaning}</Text>
            <Text style={S.meaningTxt}>{wordData.meaning}</Text>
          </View>

          {wordData.exampleSentence && (
            <View style={S.exampleBox}>
              <Text style={S.exampleTitle}>{copy.home.wordDetailExample}</Text>
              <Text style={S.exampleEn}>{wordData.exampleSentence}</Text>
              {wordData.exampleTranslation && <Text style={S.exampleTr}>{wordData.exampleTranslation}</Text>}
            </View>
          )}

          <View style={S.actions}>
            <PrimaryButton
              label={copy.home.wordDetailPracticeBtn}
              onPress={() => { onClose(); onPracticeWord(wordData); }}
            />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(28, 27, 26, 0.5)", alignItems: "center", justifyContent: "center", padding: spacing.xl },
  card: {
    width: "100%", maxWidth: 380, backgroundColor: C.surface, borderRadius: radius.xl,
    flexGrow: 0, borderWidth: 1, borderColor: C.line, elevation: 2,
  },
  cardContent: { padding: 22, gap: 14 },
  topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  badgeTxt: { flexShrink: 1, color: C.muted, fontFamily: fonts.bodyBold, fontSize: 11.5, letterSpacing: 0.6 },
  closeBtn: { padding: 4 },
  wordRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  wordInfo: { flex: 1, gap: 2 },
  word: { color: C.ink, fontFamily: fonts.display, fontSize: 26 },
  phonetic: { color: C.muted, fontSize: 13, fontStyle: "italic" },
  audioBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.primarySoft, alignItems: "center", justifyContent: "center" },
  audioBtnPre: { opacity: 0.7, transform: [{ scale: 0.95 }] },
  meaningBox: { paddingTop: 4, gap: 2 },
  meaningTitle: { color: C.muted, fontFamily: fonts.bodyMedium, fontSize: 11.5 },
  meaningTxt: { color: C.ink, fontFamily: fonts.bodySemi, fontSize: 17 },
  exampleBox: {
    backgroundColor: C.canvasWarm, padding: 14, borderRadius: radius.md,
    borderLeftWidth: 3, borderLeftColor: C.attentionStrong, gap: 4,
  },
  exampleTitle: { color: C.attentionText, fontFamily: fonts.bodyBold, fontSize: 11, letterSpacing: 0.4 },
  exampleEn: { color: C.ink, fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 20 },
  exampleTr: { color: C.muted, fontFamily: fonts.body, fontSize: 13, fontStyle: "italic", lineHeight: 18 },
  actions: { marginTop: 4 },
});
