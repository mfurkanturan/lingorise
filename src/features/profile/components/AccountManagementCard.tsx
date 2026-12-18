import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { LevelCode } from "../../../domain/models/content";
import { Copy } from "../../../i18n/en";
import { C } from "../../../theme/colors";
import { S } from "./AccountManagementCard.styles";
import { AccountIdentityCard, VerificationBadge } from "./AccountIdentityCard";
import { useAccountManagementActions } from "./useAccountManagementActions";

interface Props {
  copy: Copy;
  displayName?: string;
  avatarId?: string;
  onDisplayNameChange?: (name: string) => void;
  onAvatarChange?: (avatarId: string) => void;
  onOpenAuth: () => void;
  onLoggedOut?: () => void;
  level: LevelCode;
  xp: number;
  streak: number;
  onChangeLevel: () => void;
}


function GuestAccountBanner({ copy, onOpenAuth }: { copy: Copy; onOpenAuth: () => void }) {
  return (
    <View style={S.guestCard}>
      <Ionicons name="phone-portrait-outline" size={22} color={C.primary} />
      <View style={S.guestCopy}>
        <Text style={S.guestTitle}>{copy.profile.accountGuestBannerTitle}</Text>
        <Text style={S.guestBody}>{copy.profile?.accountGuestBody}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.profile.loginRegisterBtn}
          style={({ pressed }) => [S.authBtn, pressed && S.pressed]}
          onPress={onOpenAuth}
        >
          <Text style={S.authBtnTxt}>
            {copy.profile.loginRegisterBtn}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

type AccountActions = ReturnType<typeof useAccountManagementActions>;

interface SignedInActionsProps {
  copy: Copy;
  emailVerified: boolean;
  actions: Pick<AccountActions, "busy" | "notice" | "handleSendVerification" | "handleResetPassword"
    | "handleLogout" | "handleDeleteAccount">;
}

function SignedInAccountActions({ copy, emailVerified, actions }: SignedInActionsProps) {
  const { busy, notice } = actions;
  return (
    <View style={S.card}>
      {notice && (
        <View style={S.noticeBox}>
          <Ionicons name="information-circle" size={16} color={C.primary} />
          <Text style={S.noticeTxt}>{notice}</Text>
        </View>
      )}

      {/* Action Buttons */}
      <View style={S.actionRow}>
        {!emailVerified && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.profile.sendVerificationBtn}
            style={S.subBtn}
            onPress={actions.handleSendVerification}
            disabled={busy}
          >
            <Text style={S.subBtnTxt}>
              {copy.profile.sendVerificationBtn}
            </Text>
          </Pressable>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.profile.resetPasswordBtn}
          style={S.subBtn}
          onPress={actions.handleResetPassword}
          disabled={busy}
        >
          <Text style={S.subBtnTxt}>{copy.profile.resetPasswordBtn}</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.profile.logoutBtn}
          style={S.logoutBtn}
          onPress={actions.handleLogout}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator size="small" color={C.primary} />
          ) : (
            <Text style={S.logoutBtnTxt}>{copy.profile.logoutBtn}</Text>
          )}
        </Pressable>
      </View>

      {/* Delete Account link */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.profile.deleteAccountBtn}
        style={S.deleteBtn}
        onPress={actions.handleDeleteAccount}
        disabled={busy}
      >
        <Text style={S.deleteBtnTxt}>
          {copy.profile.deleteAccountBtn}
        </Text>
      </Pressable>
    </View>
  );
}

export function AccountManagementCard(props: Props) {
  const { copy, displayName = copy.profile.defaultDisplayName, avatarId = "sprig", onOpenAuth } = props;
  const actions = useAccountManagementActions({
    copy, displayName, avatarId, onDisplayNameChange: props.onDisplayNameChange, onLoggedOut: props.onLoggedOut,
  });
  const { user } = actions;
  const identityProps = {
    copy,
    avatarIcon: actions.currentAvatarIcon,
    avatarId,
    onAvatarChange: props.onAvatarChange,
    nameEditing: actions,
    stats: { level: props.level, xp: props.xp, streak: props.streak },
    onChangeLevel: props.onChangeLevel,
  };

  if (!user) {
    return (
      <>
        <AccountIdentityCard {...identityProps} name={displayName} />
        <GuestAccountBanner copy={copy} onOpenAuth={onOpenAuth} />
      </>
    );
  }

  return (
    <>
      <AccountIdentityCard
        {...identityProps}
        name={user.displayName || displayName}
        extra={<Text style={S.userEmail}>{user.email}</Text>}
        badge={<VerificationBadge copy={copy} verified={Boolean(user.emailVerified)} />}
      />
      <SignedInAccountActions copy={copy} emailVerified={Boolean(user.emailVerified)} actions={actions} />
    </>
  );
}
