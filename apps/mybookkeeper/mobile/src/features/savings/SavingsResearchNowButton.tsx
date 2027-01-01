import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import { useStartSavingsResearchMutation } from "@mybookkeeper/api-client/store/savingsApi";
import { LoadingButton, useToast } from "@platform/mobile";
import { SAVINGS_WRITE_MESSAGES as WRITE_MESSAGES } from "../../constants/savings";
import { savingsWriteFailure } from "./savingsWriteFailure";

interface SavingsResearchNowButtonProps {
  runInProgress: boolean;
  limitReached: boolean;
}

/**
 * Starts a research run in the background. The answer comes back at once; the screen then polls until the run
 * finishes. A refusal (already running, daily limit) shows the server's own reason.
 */
export default function SavingsResearchNowButton({ runInProgress, limitReached }: SavingsResearchNowButtonProps) {
  const { showToast } = useToast();
  const [start, { isLoading }] = useStartSavingsResearchMutation();

  async function press(): Promise<void> {
    try {
      await start().unwrap();
      showToast(MSG.researchStarted, "success");
    } catch (error) {
      showToast(savingsWriteFailure(error, { unsure: WRITE_MESSAGES.researchUnsure, fallback: MSG.researchFailed }), "error");
    }
  }

  return (
    <LoadingButton disabled={limitReached} isLoading={isLoading || runInProgress} loadingText={MSG.researching} onPress={press} testID="savings-research-now">
      {MSG.researchNow}
    </LoadingButton>
  );
}
