import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import { useSetSavingsResearchEnabledMutation } from "@mybookkeeper/api-client/store/savingsApi";
import { LoadingButton, useToast } from "@platform/mobile";
import { SAVINGS_WRITE_MESSAGES as WRITE_MESSAGES } from "../../constants/savings";
import { savingsWriteFailure } from "./savingsWriteFailure";

interface SavingsResearchToggleButtonProps {
  /** The state the button switches research to. */
  turnOn: boolean;
}

/** Turns daily research on or off; the answer is the new overview, so the screen switches at once. */
export default function SavingsResearchToggleButton({ turnOn }: SavingsResearchToggleButtonProps) {
  const { showToast } = useToast();
  const [setEnabled, { isLoading }] = useSetSavingsResearchEnabledMutation();

  async function press(): Promise<void> {
    try {
      await setEnabled(turnOn).unwrap();
      showToast(turnOn ? MSG.turnedOn : MSG.turnedOff, "success");
    } catch (error) {
      showToast(savingsWriteFailure(error, { unsure: WRITE_MESSAGES.settingUnsure, fallback: MSG.toggleFailed }), "error");
    }
  }

  return (
    <LoadingButton
      isLoading={isLoading}
      loadingText={turnOn ? MSG.turningOn : MSG.turningOff}
      onPress={press}
      testID={turnOn ? "savings-turn-on" : "savings-turn-off"}
      variant={turnOn ? "primary" : "secondary"}
    >
      {turnOn ? MSG.turnOn : MSG.turnOff}
    </LoadingButton>
  );
}
