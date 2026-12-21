import { SUGGEST_COPY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { LoadingButton } from "@platform/mobile";
import { Keyboard } from "react-native";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";

interface SuggestionSendButtonProps {
  label: string;
  submitting: boolean;
  /** Waiting for the human check to hand over a token. */
  waitingForCheck: boolean;
  /** Rate limited, or nothing to send. */
  blocked: boolean;
  onPress: () => void;
}

/** The form's one primary action: a spinner and "Reading your idea…" the moment it's tapped, and no second send while it works. */
export default function SuggestionSendButton({ label, submitting, waitingForCheck, blocked, onPress }: SuggestionSendButtonProps) {
  return (
    <LoadingButton
      disabled={waitingForCheck || blocked}
      isLoading={submitting}
      loadingText={SUGGEST_COPY.submitting}
      onPress={() => {
        Keyboard.dismiss();
        onPress();
      }}
      testID={SUGGEST_TEST_IDS.send}
    >
      {waitingForCheck ? SUGGEST_COPY.waitingForCheck : label}
    </LoadingButton>
  );
}
