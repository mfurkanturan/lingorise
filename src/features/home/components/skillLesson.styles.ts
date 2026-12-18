import { StyleSheet } from "react-native";
import { C } from "../../../theme/colors";
import { fonts, typeScale } from "../../../theme/typography";

export const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.canvas },
  body: { padding: 20, gap: 16, width: "100%", maxWidth: 620, alignSelf: "center", paddingBottom: 44 },
  title: { fontFamily: fonts.display, fontSize: typeScale.display, color: C.ink },
  section: { flexShrink: 1, fontFamily: fonts.displaySemi, fontSize: typeScale.section, color: C.ink },
  eyebrow: { fontFamily: fonts.bodyBold, color: C.attentionText, fontSize: typeScale.caption },
  bodyText: { fontFamily: fonts.body, color: C.ink, fontSize: 16, lineHeight: 25 },
  example: { fontFamily: fonts.bodyMedium, fontSize: 16, lineHeight: 24, color: C.ink },
  caption: { fontFamily: fonts.body, color: C.muted, fontSize: typeScale.caption },
  bar: { flexDirection: "row", alignItems: "center", gap: 12 },
  panel: { backgroundColor: C.surface, borderColor: C.line, borderWidth: 1, borderRadius: 12, padding: 16, gap: 12 },
  back: {
    minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: C.line, borderRadius: 10,
  },
  action: {
    flexDirection: "row", gap: 10, alignItems: "center", minHeight: 48, padding: 13,
    backgroundColor: C.surface, borderRadius: 10, borderWidth: 1, borderColor: C.line,
  },
  primary: { backgroundColor: C.attentionStrong, borderColor: C.attentionStrong, justifyContent: "center" },
  actionText: { flexShrink: 1, color: C.ink, fontFamily: fonts.bodyBold, fontSize: typeScale.body },
  light: { color: C.surface },
  pressed: { opacity: 0.8 },
  correct: { backgroundColor: C.successSoft },
  incorrect: { backgroundColor: C.attentionSoft },
});
