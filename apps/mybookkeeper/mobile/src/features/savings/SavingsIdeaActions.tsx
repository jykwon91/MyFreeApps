import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import { useSetSavingsIdeaStatusMutation } from "@mybookkeeper/api-client/store/savingsApi";
import type { SavingsIdeaStatus } from "@mybookkeeper/api-client/types/savings/savings-idea-status";
import { askChoice, Banner, LoadingButton, useTheme, useToast } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES, SAVINGS_WRITE_MESSAGES as WRITE_MESSAGES } from "../../constants/savings";
import { savingsWriteFailure } from "./savingsWriteFailure";

interface SavingsIdeaActionsProps {
  ideaId: string;
}

/** Done and Dismiss. Either takes the idea off the list, and a later run won't bring it back, so Dismiss asks first. */
export default function SavingsIdeaActions({ ideaId }: SavingsIdeaActionsProps) {
  const { spacing } = useTheme();
  const { showToast } = useToast();
  const [setStatus, { isLoading, originalArgs }] = useSetSavingsIdeaStatusMutation();
  const [failure, setFailure] = useState<string | null>(null);
  const pending = isLoading ? originalArgs?.status : undefined;

  async function mark(status: SavingsIdeaStatus): Promise<void> {
    setFailure(null);
    try {
      await setStatus({ id: ideaId, status }).unwrap();
      showToast(status === "done" ? MSG.markedDone : MSG.dismissed, "success");
    } catch (error) {
      setFailure(savingsWriteFailure(error, { unsure: WRITE_MESSAGES.ideaUnsure, fallback: MSG.statusFailed, gone: MESSAGES.ideaGone }));
    }
  }

  function askToDismiss(): void {
    askChoice(MESSAGES.dismissTitle, MESSAGES.dismissBody, [
      { text: MESSAGES.keepIdea, style: "cancel" },
      { text: MSG.dismiss, style: "destructive", onPress: () => void mark("dismissed") },
    ]);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {failure ? <Banner message={failure} /> : null}
      <LoadingButton disabled={isLoading} isLoading={pending === "done"} loadingText={MSG.markingDone} onPress={() => mark("done")} testID="savings-idea-done">
        {MSG.markDone}
      </LoadingButton>
      <LoadingButton disabled={isLoading} isLoading={pending === "dismissed"} loadingText={MSG.dismissing} onPress={askToDismiss} testID="savings-idea-dismiss" variant="secondary">
        {MSG.dismiss}
      </LoadingButton>
    </View>
  );
}
