import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AuthTextField, PasswordVisibilityToggle } from "../components/AuthTextField";
import { C } from "../theme/colors";
import { S } from "./AuthScreen.styles";
import { Dispatch, SetStateAction } from "react";
import { Copy } from "../i18n/en";

type Mode = "login" | "register" | "forgot";
type ErrorField = "name" | "email" | "password" | "general" | null;
export interface AuthScreenBodyProps {
  copy: Copy; mode: Mode; setMode: Dispatch<SetStateAction<Mode>>; name: string; setName: (v: string) => void;
  email: string; setEmail: (v: string) => void; password: string; setPassword: (v: string) => void;
  showPassword: boolean; setShowPassword: (v: boolean) => void; busy: boolean; error: string;
  setError: (v: string) => void; errorField: ErrorField; setErrorField: (v: ErrorField) => void;
  success: boolean; resetSent: boolean; setResetSent: (v: boolean) => void; submitLabel: string;
  submit: () => void; onContinueAsGuest?: () => void;
}

function submitButtonText(props: AuthScreenBodyProps) {
  const { copy, mode } = props;
  if (mode === "register") return copy.auth.submitRegister;
  return mode === "login" ? copy.auth.submitLogin : copy.auth.sendResetEmailBtn;
}

function switchText(props: AuthScreenBodyProps) {
  const { copy, mode } = props;
  if (mode === "register") return { lead: copy.auth.switchHasAccount, link: copy.auth.switchHasAccountLink };
  if (mode === "login") return { lead: copy.auth.switchNoAccount, link: copy.auth.switchNoAccountLink };
  return { lead: copy.auth.switchForgotLead, link: copy.auth.switchForgotLink };
}

/** Name (register only), email and password (not in forgot mode) inputs. */
export function AuthFormFields(props: AuthScreenBodyProps) {
  const { copy, mode, setMode, name, setName, email, setEmail, password, setPassword, showPassword,
    setShowPassword, setError, errorField, setErrorField } = props;
  return (
    <>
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
    </>
  );
}

/** Error line, submit, terms, mode switch and guest entry under the inputs. */
export function AuthFormActions(props: AuthScreenBodyProps) {
  const { copy, mode, setMode, busy, error, setError, setErrorField, submitLabel, submit, onContinueAsGuest } = props;
  const switchCopy = switchText(props);
  return (
    <>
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
            {submitButtonText(props)}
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
          mode === "register" ? copy.auth.switchToLoginA11y : copy.auth.switchToRegisterA11y
        }
        onPress={() => {
          setMode(mode === "register" ? "login" : "register");
          setError("");
          setErrorField(null);
        }}
        style={S.switchBtn}
      >
        <Text style={S.switchRegular}>
          {switchCopy.lead}{switchCopy.lead.endsWith(" ") ? "" : " "}
          <Text style={S.switchHighlight}>{switchCopy.link}</Text>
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
    </>
  );
}
