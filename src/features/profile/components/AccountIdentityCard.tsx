import { Ionicons } from "@expo/vector-icons";
import { ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { LevelCode } from "../../../domain/models/content";
import { Copy } from "../../../i18n/en";
import { formatTemplate } from "../../../utils/formatters";
import { C } from "../../../theme/colors";
import { S } from "./AccountManagementCard.styles";
import { AvatarPicker } from "./AvatarPicker";
import { EditableAccountName } from "./EditableAccountName";

export interface NameEditing {
  editingName: boolean;
  nameInput: string;
  setNameInput: (value: string) => void;
  setEditingName: (editing: boolean) => void;
  handleSaveName: () => void;
}

export interface AccountIdentityCardProps {
  copy: Copy;
  name: string;
  extra?: ReactNode;
  badge?: ReactNode;
  avatarIcon: React.ComponentProps<typeof Ionicons>["name"];
  avatarId: string;
  onAvatarChange?: (avatarId: string) => void;
  nameEditing: NameEditing;
  stats: { level: LevelCode; xp: number; streak: number };
  onChangeLevel: () => void;
}

/** Compact open identity row; tapping the avatar reveals the avatar picker. */
export function AccountIdentityCard(props: AccountIdentityCardProps) {
  const { copy, name, extra, badge, avatarIcon, nameEditing, stats } = props;
  const [pickerOpen, setPickerOpen] = useState(false);

  return (
    <View style={S.identityOpen}>
      <View style={S.headerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.profile.avatarPickerLabel}
          style={({ pressed }) => [S.avatarLarge, pressed && S.pressed]}
          onPress={() => setPickerOpen(open => !open)}
        >
          <Ionicons name={avatarIcon} size={36} color={C.primary} />
        </Pressable>
        <View style={S.copy}>
          <View style={S.nameRow}>
            <EditableAccountName
              copy={copy}
              name={name.trim() || copy.profile.guestName}
              nameStyle={S.identityName}
              editing={nameEditing.editingName}
              nameInput={nameEditing.nameInput}
              onNameInputChange={nameEditing.setNameInput}
              onStartEdit={() => nameEditing.setEditingName(true)}
              onSave={nameEditing.handleSaveName}
              badge={badge}
            />
          </View>
          {extra}
          <Text style={S.identityMeta}>
            {stats.level} · {stats.xp} XP · {formatTemplate(copy.home.profileStreak, { count: stats.streak })}
          </Text>
        </View>
      </View>
      {pickerOpen && (
        <AvatarPicker
          copy={copy}
          avatarId={props.avatarId}
          onAvatarChange={(id) => {
            props.onAvatarChange?.(id);
            setPickerOpen(false);
          }}
        />
      )}
    </View>
  );
}

export function VerificationBadge({ copy, verified }: { copy: Copy; verified: boolean }) {
  if (verified) {
    return (
      <View style={S.verifiedBadge}>
        <Ionicons name="checkmark-circle" size={12} color={C.success} />
        <Text style={S.verifiedBadgeTxt}>
          {copy.profile.verifiedBadge}
        </Text>
      </View>
    );
  }
  return (
    <View style={S.unverifiedBadge}>
      <Ionicons name="alert-circle" size={12} color={C.attention} />
      <Text style={S.unverifiedBadgeTxt}>
        {copy.profile.unverifiedBadge}
      </Text>
    </View>
  );
}
