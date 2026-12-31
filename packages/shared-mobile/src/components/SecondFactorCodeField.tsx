import type { ComponentRef, Ref } from "react";
import { Pressable, Text, type TextInput } from "react-native";
import type { useSecondFactorCode } from "../hooks/useSecondFactorCode";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import FormField from "./FormField";

interface SecondFactorCodeFieldProps {
  secondFactor: ReturnType<typeof useSecondFactorCode>;
  error?: string;
  autoFocus?: boolean;
  testID?: string;
  editable?: boolean;
  /** Off hides the switch to a recovery code, for someone who has none. */
  offersRecoveryCode?: boolean;
  onToggle?: () => void;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export default function SecondFactorCodeField({ secondFactor, error, autoFocus, editable, offersRecoveryCode = true, onToggle, ref, testID }: SecondFactorCodeFieldProps) {
  const { colors, fontSize } = useTheme();
  const { code, usesRecoveryCode, change, toggleRecoveryCode } = secondFactor;

  return (
    <>
      <FormField
        autoCapitalize={usesRecoveryCode ? "characters" : "none"}
        autoComplete={usesRecoveryCode ? "off" : "one-time-code"}
        autoCorrect={false}
        autoFocus={autoFocus}
        editable={editable}
        error={error}
        keyboardType={usesRecoveryCode ? "default" : "number-pad"}
        label={usesRecoveryCode ? "Recovery code" : "Authentication code"}
        onChangeText={change}
        ref={ref}
        testID={testID}
        textContentType={usesRecoveryCode ? "none" : "oneTimeCode"}
        value={code}
      />
      {offersRecoveryCode ? (
        <Pressable
          accessibilityRole="button"
          disabled={editable === false}
          onPress={() => {
            toggleRecoveryCode();
            onToggle?.();
          }}
          style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
        >
          <Text style={{ color: colors.primary, fontSize: fontSize.sm, textDecorationLine: "underline" }}>
            {usesRecoveryCode ? "Use authenticator code instead" : "Use a recovery code instead"}
          </Text>
        </Pressable>
      ) : null}
    </>
  );
}
