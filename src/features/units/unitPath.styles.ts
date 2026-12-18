import { StyleSheet } from "react-native";
import { C } from "../../theme/colors";
import { fonts, typeScale } from "../../theme/typography";

export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.canvas },
  sheet: { gap: 16, padding: 20, paddingBottom: 48, maxWidth: 620, width: "100%", alignSelf: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  back: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  group: { gap: 10 },
  card: { padding: 16, gap: 10, backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 12 },
  paper: { padding: 18, gap: 10, backgroundColor: C.rewardSoft, borderRadius: 12 },
  document: { fontFamily: fonts.bodySemi, color: C.ink, fontSize: 16, lineHeight: 26 },
  grow: { flex: 1 },
  heroBody: { flex: 1, gap: 5, borderLeftWidth: 1, borderColor: C.attentionBorder, paddingLeft: 13 },
  word: { flexShrink: 1, fontFamily: fonts.displaySemi, fontSize: 19, color: C.primary },
  caption: { fontFamily: fonts.body, fontSize: typeScale.caption, color: C.muted },
  unitRow: {
    flexDirection: "row", alignItems: "center", gap: 12, minHeight: 62,
    borderBottomWidth: 1, borderColor: C.line, paddingVertical: 7,
  },
  icon: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: C.successSoft,
    alignItems: "center", justifyContent: "center",
  },
  wordRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, paddingVertical: 9 },
  divider: { borderTopWidth: 1, borderColor: C.lineSoft },
  track: { flexDirection: "row", gap: 4 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: C.line },
  filled: { backgroundColor: C.attentionStrong },
  choiceRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  hero: {
    flexDirection: "row", alignItems: "center", gap: 14, padding: 18,
    backgroundColor: C.attentionStrong, borderRadius: 16,
  },
  heading: { fontFamily: fonts.displaySemi, fontSize: typeScale.section, color: C.ink },
  title: { fontFamily: fonts.display, fontSize: typeScale.display, color: C.ink },
  tag: { fontFamily: fonts.bodyBold, fontSize: typeScale.caption, color: C.attentionText },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: C.ink },
  example: { fontFamily: fonts.bodySemi, fontSize: 16, color: C.primary },
  button: {
    minHeight: 46, justifyContent: "center", padding: 12, borderRadius: 10,
    borderWidth: 1, borderColor: C.line, backgroundColor: C.surface,
  },
  buttonText: { fontFamily: fonts.bodyBold, fontSize: typeScale.body, color: C.ink },
  primary: { alignItems: "center", backgroundColor: C.attentionStrong, borderColor: C.attentionStrong },
  white: { color: C.surface },
  pressed: { opacity: 0.8 },
  input: {
    padding: 14, minHeight: 48, borderRadius: 10, borderWidth: 1,
    borderColor: C.primaryBorder, color: C.ink, fontSize: 17,
  },
  correct: { backgroundColor: C.successSoft },
  incorrect: { backgroundColor: C.attentionSoft },
});
