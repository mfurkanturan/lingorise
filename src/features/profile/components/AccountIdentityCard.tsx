import { Ionicons } from "@expo/vector-icons";
import { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { LevelCode } from "../../../domain/models/content";
import { Copy } from "../../../i18n/en";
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

/** Avatar, editable name, progress line and avatar picker shared by guest and signed-in states. */
export function AccountIdentityCard(props: AccountIdentityCardProps) {
  const { copy, name, extra, badge, avatarIcon, nameEditing, stats, onChangeLevel } = props;
  return (
    <View style={S.card}>
      <View style={S.headerRow}>
        <View style={S.avatarLarge}>
          <Ionicons name={avatarIcon} size={38} color={C.primary} />
        </View>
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
            {stats.level} · {stats.xp} XP · {stats.streak} {copy.home.streakSuffix} seri
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.profile.changeLevelBtn}
            style={({ pressed }) => [S.changeLevelBtn, pressed && S.pressed]}
            onPress={onChangeLevel}
          >
            <Text style={S.changeLevelTxt}>{copy.profile.changeLevelBtn}</Text>
          </Pressable>
        </View>
      </View>
      <AvatarPicker copy={copy} avatarId={props.avatarId} onAvatarChange={props.onAvatarChange} />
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
