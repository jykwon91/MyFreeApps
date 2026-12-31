import { useState } from "react";
import { Text } from "react-native";
import { requestTwoStepDisable } from "../auth/twoStepApi";
import { TWO_STEP_MESSAGES as MESSAGES } from "../constants/twoStep";
import { useSecondFactorCode } from "../hooks/useSecondFactorCode";
import { useTheme } from "../theme/useTheme";
import type { TwoStepTurnOffSheetProps } from "../types/TwoStepTurnOffSheetProps";
import Banner from "./Banner";
import KeyboardAwareScroll from "./KeyboardAwareScroll";
import LoadingButton from "./LoadingButton";
import SecondFactorCodeField from "./SecondFactorCodeField";
import SheetModal from "./SheetModal";

export default function TwoStepTurnOffSheet({ offersRecoveryCode, onClose, onSettled }: TwoStepTurnOffSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const secondFactor = useSecondFactorCode();
  const [codeError, setCodeError] = useState<string | undefined>();
  const [failure, setFailure] = useState<string | null>(null);
  const [isTurningOff, setIsTurningOff] = useState(false);

  function close(): void {
    if (!isTurningOff) onClose();
  }

  async function submit(): Promise<void> {
    setCodeError(undefined);
    setFailure(null);
    setIsTurningOff(true);
    const result = await requestTwoStepDisable(secondFactor.code);
    setIsTurningOff(false);
    switch (result) {
      case "wrong_code":
        secondFactor.clear();
        setCodeError(secondFactor.usesRecoveryCode ? MESSAGES.wrongTurnOffRecoveryCode : MESSAGES.wrongTurnOffCode);
        return;
      case "rate_limited":
        secondFactor.clear();
        setFailure(MESSAGES.tooManyTries);
        return;
      default:
        onSettled(result);
    }
  }

  return (
    <SheetModal isOpen onRequestClose={close}>
      <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.md, padding: spacing.lg }} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={{ color: colors.foreground, fontSize: fontSize.lg, fontWeight: "600" }}>
          {offersRecoveryCode ? MESSAGES.turnOffCodeHeading : MESSAGES.turnOffAppCodeHeading}
        </Text>
        {failure ? <Banner message={failure} /> : null}
        <SecondFactorCodeField
          autoFocus
          editable={!isTurningOff}
          error={codeError}
          offersRecoveryCode={offersRecoveryCode}
          onToggle={() => setCodeError(undefined)}
          secondFactor={secondFactor}
        />
        <LoadingButton
          disabled={!secondFactor.isComplete}
          isLoading={isTurningOff}
          loadingText={MESSAGES.turningOff}
          onPress={submit}
          variant="destructive"
        >
          {MESSAGES.confirmTurnOff}
        </LoadingButton>
        <LoadingButton disabled={isTurningOff} onPress={close} variant="ghost">
          {MESSAGES.cancel}
        </LoadingButton>
        {offersRecoveryCode ? (
          <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{MESSAGES.turnOffNote}</Text>
        ) : null}
      </KeyboardAwareScroll>
    </SheetModal>
  );
}
