import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { C } from "../../../theme/colors";
import { Copy } from "../../../i18n/en";
import { formatTemplate } from "../../../utils/formatters";
import { S } from "./AccountManagementCard.styles";

export const AVATARS = [
  { id: "sprig", icon: "leaf-outline" as const, labelKey: "avatarSprigLabel" as const },
  { id: "sprout", icon: "sunny-outline" as const, labelKey: "avatarSproutLabel" as const },
  { id: "flower", icon: "flower-outline" as const, labelKey: "avatarFlowerLabel" as const },
  { id: "tree", icon: "earth-outline" as const, labelKey: "avatarTreeLabel" as const },
  { id: "heart", icon: "heart-outline" as const, labelKey: "avatarHeartLabel" as const },
];

/**
 * Identical in both the guest and signed-in card states — extracted so it
 * exists once (roadmap 18-srs-flow-hardening.md ARCH-003).
 */
export function AvatarPicker({
  copy,
  avatarId,
  onAvatarChange,
}: {
  copy: Copy;
  avatarId: string;
  onAvatarChange?: (avatarId: string) => void;
}) {
  return (
    <View style={S.avatarRow}>
      <Text style={S.avatarLabel}>{copy.profile.avatarPickerLabel}</Text>
      <View style={S.avatarList}>
        {AVATARS.map((av) => (
          <Pressable
            key={av.id}
            onPress={() => onAvatarChange && onAvatarChange(av.id)}
            style={[S.avatarBtn, avatarId === av.id && S.avatarBtnActive]}
            accessibilityRole="radio"
            accessibilityLabel={formatTemplate(copy.profile.avatarA11yLabel, { name: copy.profile[av.labelKey] })}
            accessibilityState={{ selected: avatarId === av.id }}
          >
            <Ionicons name={av.icon} size={20} color={avatarId === av.id ? C.white : C.primary} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
