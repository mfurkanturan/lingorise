import { View } from "react-native";
import { AuthResetSentPanel, AuthSuccessPanel } from "../components/AuthStatusPanel";
import { S } from "./AuthScreen.styles";
import { AuthFormActions, AuthFormFields, AuthScreenBodyProps } from "./AuthScreenForm";

export function AuthScreenBody(props: AuthScreenBodyProps) {
  const { copy, setMode, success, resetSent, setResetSent, setError } = props;
  if (success) {
    return (
      <AuthSuccessPanel
        title={copy.auth.successTitle}
        subtitle={copy.auth.successSubtitle}
      />
    );
  }
  if (resetSent) {
    return (
      <AuthResetSentPanel
        title={copy.auth.resetEmailSentSuccess}
        subtitle={copy.auth.forgotPasswordSubtitle}
        backToLoginLabel={copy.auth.backToLogin}
        onBackToLogin={() => {
          setResetSent(false);
          setMode("login");
          setError("");
        }}
      />
    );
  }
  return (
    <View style={S.form}>
      <AuthFormFields {...props} />
      <AuthFormActions {...props} />
    </View>
  );
}
