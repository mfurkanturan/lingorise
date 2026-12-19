import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import { C } from "../theme/colors";
import { AppDialog } from "./AppDialog";

interface Props {
  title: string;
  message: string;
  accessibilityLabel?: string;
  confirmLabel?: string;
  tone?: "muted" | "light";
  reduceMotion?: boolean;
}

/**
 * Subtle inline info icon (`i`) that opens a concise branded explanation dialog.
 */
export function InfoButton({
  title,
  message,
  accessibilityLabel,
  confirmLabel = "Anladım",
  tone = "muted",
  reduceMotion = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const iconColor = tone === "light" ? C.surface : C.muted;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? title}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={({ pressed }) => [S.btn, pressed && S.pressed]}
        onPress={(event) => {
          event.stopPropagation?.();
          setOpen(true);
        }}
      >
        <Ionicons name="information-circle-outline" size={18} color={iconColor} />
      </Pressable>

      <AppDialog
        visible={open}
        title={title}
        message={message}
        icon={{ name: "information-circle-outline", tone: "primary" }}
        primaryAction={{ label: confirmLabel, onPress: () => setOpen(false) }}
        onRequestClose={() => setOpen(false)}
        reduceMotion={reduceMotion}
      />
    </>
  );
}

const S = StyleSheet.create({
  btn: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    opacity: 0.78,
  },
  pressed: {
    opacity: 0.5,
  },
});
