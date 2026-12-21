import { meTooAccessibleLabel, meTooLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/storyCardText";
import { LoadingButton } from "@platform/mobile";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";

interface MeTooButtonProps {
  title: string;
  count: number;
  voted: boolean;
  pending: boolean;
  onToggle: () => void;
}

/** "Me too": a toggle. Pressed it reads "You asked too", and tapping again takes the vote back; a spinner shows while it saves. */
export default function MeTooButton({ title, count, voted, pending, onToggle }: MeTooButtonProps) {
  return (
    <LoadingButton
      accessibilityLabel={meTooAccessibleLabel(title, count)}
      accessibilityState={{ selected: voted }}
      isLoading={pending}
      loadingText={meTooLabel(voted)}
      onPress={onToggle}
      testID={SUGGEST_TEST_IDS.meToo}
      variant={voted ? "primary" : "secondary"}
    >
      {meTooLabel(voted)}
    </LoadingButton>
  );
}
