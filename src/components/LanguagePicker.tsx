import { Pressable, StyleSheet, Text, View } from "react-native";
import { Copy, Locale } from "../i18n/en";
import { C } from "../theme/colors";

interface Props {
  copy: Copy;
  label: string;
  value: Locale;
  onChange: (language: Locale) => void;
}

export function LanguagePicker({ copy, label, value, onChange }: Props) {
  const names = { tr: copy.profile.turkish, en: copy.profile.english };
  return (
    <View style={S.segment}>
      {(["tr", "en"] as const).map(language => (
        <Pressable key={language} accessibilityRole="button" accessibilityState={{ selected: language === value }}
          accessibilityLabel={label + ", " + names[language]} onPress={() => onChange(language)}
          style={[S.option, language === value && S.optionActive]}>
          <Text style={[S.optionText, language === value && S.optionTextActive]}>{names[language]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const S = StyleSheet.create({
  segment: { flexDirection: "row", borderRadius: 12, padding: 3, backgroundColor: C.canvasWarm, gap: 2 },
  option: { minHeight: 38, minWidth: 64, paddingHorizontal: 10, alignItems: "center", justifyContent: "center", borderRadius: 9 },
  optionActive: { backgroundColor: C.surface },
  optionText: { color: C.muted, fontSize: 13, fontWeight: "600" },
  optionTextActive: { color: C.ink, fontWeight: "700" },
});
