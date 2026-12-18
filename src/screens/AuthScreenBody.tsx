import { Dispatch, SetStateAction } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Copy } from "../i18n/en";
import { AuthTextField, PasswordVisibilityToggle } from "../components/AuthTextField";
import { AuthResetSentPanel, AuthSuccessPanel } from "../components/AuthStatusPanel";
import { C } from "../theme/colors";
import { S } from "./AuthScreen.styles";

type Mode = "login" | "register" | "forgot";
type ErrorField = "name" | "email" | "password" | "general" | null;
interface Props {
  copy: Copy; mode: Mode; setMode: Dispatch<SetStateAction<Mode>>; name: string; setName: (v: string) => void;
  email: string; setEmail: (v: string) => void; password: string; setPassword: (v: string) => void;
  showPassword: boolean; setShowPassword: (v: boolean) => void; busy: boolean; error: string;
  setError: (v: string) => void; errorField: ErrorField; setErrorField: (v: ErrorField) => void;
  success: boolean; resetSent: boolean; setResetSent: (v: boolean) => void; submitLabel: string;
  submit: () => void; onContinueAsGuest?: () => void;
}
export function AuthScreenBody(props: Props) {
  const { copy, mode, setMode, name, setName, email, setEmail, password, setPassword, showPassword,
    setShowPassword, busy, error, setError, errorField, setErrorField, success, resetSent, setResetSent,
    submitLabel, submit, onContinueAsGuest } = props;
  return (
            success ? (
              <AuthSuccessPanel
                title={copy.auth.successTitle}
                subtitle={copy.auth.successSubtitle}
              />
            ) : resetSent ? (
              <AuthResetSentPanel
                title={copy.auth.resetEmailSentSuccess}
                subtitle={copy.auth.forgotPasswordSubtitle}
                backToLoginLabel="Giriş ekranına dön"
                onBackToLogin={() => {
                  setResetSent(false);
                  setMode("login");
                  setError("");
                }}
              />
            ) : (
              <View style={S.form}>
                {mode === "register" && (
                  <AuthTextField
                    label={copy.auth.nameLabel}
                    icon="person-outline"
                    value={name}
                    onChangeText={(txt) => {
                      setName(txt);
                      if (errorField === "name") setError("");
                    }}
                    placeholder={copy.auth.namePlaceholder}
                    accessibilityLabel={copy.auth.nameLabel}
                    hasError={errorField === "name"}
                    autoCapitalize="words"
                  />
                )}

                <AuthTextField
                  label={copy.auth.emailLabel}
                  icon="mail-outline"
                  value={email}
                  onChangeText={(txt) => {
                    setEmail(txt);
                    if (errorField === "email") setError("");
                  }}
                  placeholder={copy.auth.emailPlaceholder}
                  accessibilityLabel={copy.auth.emailLabel}
                  hasError={errorField === "email"}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />

                {mode !== "forgot" && (
                  <AuthTextField
                    label={copy.auth.passwordLabel}
                    icon="lock-closed-outline"
                    value={password}
                    onChangeText={(txt) => {
                      setPassword(txt);
                      if (errorField === "password") setError("");
                    }}
                    placeholder={copy.auth.passwordPlaceholder}
                    accessibilityLabel={copy.auth.passwordLabel}
                    hasError={errorField === "password"}
                    secureTextEntry={!showPassword}
                    hintText={copy.auth.passwordHint}
                    labelAccessory={
                      mode === "login" ? (
                        <Pressable
                          onPress={() => {
                            setMode("forgot");
                            setError("");
                            setErrorField(null);
                          }}
                        >
                          <Text style={S.forgotLink}>{copy.auth.forgotPasswordLink}</Text>
                        </Pressable>
                      ) : undefined
                    }
                    rightAccessory={
                      <PasswordVisibilityToggle
                        visible={showPassword}
                        onToggle={() => setShowPassword(!showPassword)}
                        showLabel={copy.auth.showPassword}
                        hideLabel={copy.auth.hidePassword}
                      />
                    }
                  />
                )}

                {!!error && (
                  <View style={S.errorBox} accessibilityLiveRegion="assertive">
                    <Ionicons name="alert-circle" size={17} color={C.attentionText} />
                    <Text style={S.errorText}>{error}</Text>
                  </View>
                )}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={submitLabel}
                  style={({ pressed }) => [S.primaryBtn, busy && S.primaryBtnBusy, pressed && S.btnPressed]}
                  onPress={submit}
                  disabled={busy}
                >
                  {busy ? (
                    <ActivityIndicator color={C.ink} />
                  ) : (
                    <Text style={S.primaryBtnTxt}>
                      {mode === "register"
                        ? copy.auth.submitRegister
                        : mode === "login"
                          ? copy.auth.submitLogin
                          : copy.auth.sendResetEmailBtn}
                    </Text>
                  )}
                </Pressable>

                {mode === "register" && (
                  <Text style={S.termsText}>
                    {copy.auth.termsNotice}
                  </Text>
                )}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    mode === "register" ? "Zaten hesabın var mı? Giriş yap" : "Hesabın yok mu? Kayıt ol"
                  }
                  onPress={() => {
                    setMode(mode === "register" ? "login" : "register");
                    setError("");
                    setErrorField(null);
                  }}
                  style={S.switchBtn}
                >
                  <Text style={S.switchRegular}>
                    {mode === "register"
                      ? copy.auth.switchHasAccount
                      : mode === "login"
                        ? copy.auth.switchNoAccount
                        : "Giriş ekranına dönmek için "}
                    <Text style={S.switchHighlight}>
                      {mode === "register"
                        ? copy.auth.switchHasAccountLink
                        : mode === "login"
                          ? copy.auth.switchNoAccountLink
                          : "Giriş yap"}
                    </Text>
                  </Text>
                </Pressable>

                {onContinueAsGuest && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={copy.auth.continueAsGuest}
                    style={S.guestBtn}
                    onPress={onContinueAsGuest}
                  >
                    <Text style={S.guestTxt}>{copy.auth.continueAsGuest}</Text>
                  </Pressable>
                )}
              </View>
            )
  );
}

