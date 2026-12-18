import { Pressable, Text } from "react-native";
import { EverydayUnit, UnitStage } from "../../domain/models/lessons";
import { Copy } from "../../i18n/en";
import { s } from "./unitPath.styles";

export type LessonCopy = Copy["lessons"];
export type Stage = UnitStage | "review";
export type Session = { unit: EverydayUnit; stage: Stage };

export interface UnitPathProps {
  locale: "en" | "tr";
  history: Record<string, number>;
  complete: (key: string) => void;
}

export function stageName(c: LessonCopy, stage: UnitStage) {
  const names: Record<UnitStage, string> = {
    words: c.stageWords,
    grammar: c.stageGrammar,
    listening: c.stageListening,
    reading: c.stageReading,
  };
  return names[stage];
}

export function UnitButton({ label, press, primary = false }: {
  label: string; press: () => void; primary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={press}
      style={({ pressed }) => [s.button, primary && s.primary, pressed && s.pressed]}
    >
      <Text style={[s.buttonText, primary && s.white]}>{label}</Text>
    </Pressable>
  );
}
