import type { TwoStepTurnOffSettled } from "./TwoStepTurnOffSettled";

export interface TwoStepTurnOffSheetProps {
  /** False for someone who never saw their recovery codes: only the authenticator is asked for. */
  offersRecoveryCode: boolean;
  onClose: () => void;
  /** Called once the sheet should close. */
  onSettled: (result: TwoStepTurnOffSettled) => void;
}
