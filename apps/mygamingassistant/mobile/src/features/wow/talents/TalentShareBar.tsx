import { useCopyText, LoadingButton, useTheme } from "@platform/mobile";
import { Keyboard, View } from "react-native";
import { TALENT_MESSAGES, TALENTS_TEST_IDS } from "../../../constants/wowTalents";

interface TalentShareBarProps {
  /** The address to share, from the build alone (never any name from the player's own pages). */
  url: string;
  /** What the link says when it's on the clipboard. */
  copiedMessage: string;
  /** Nothing to reset when no point is spent. */
  canReset: boolean;
  onReset: () => void;
}

/** "Copy link" (to the build's address) and "Reset". Reset asks first, since it takes every point back. */
export default function TalentShareBar({ url, copiedMessage, canReset, onReset }: TalentShareBarProps) {
  const { spacing } = useTheme();
  const copyText = useCopyText();
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }} testID={TALENTS_TEST_IDS.shareBar}>
      <LoadingButton
        loadingText={TALENT_MESSAGES.copyingLink}
        onPress={() => {
          Keyboard.dismiss();
          return copyText(url, copiedMessage, TALENT_MESSAGES.copyLinkFailed);
        }}
        style={{ flex: 1 }}
        testID={TALENTS_TEST_IDS.copyLink}
        variant="secondary"
      >
        {TALENT_MESSAGES.copyLink}
      </LoadingButton>
      <LoadingButton disabled={!canReset} onPress={onReset} style={{ flex: 1 }} testID={TALENTS_TEST_IDS.reset} variant="secondary">
        {TALENT_MESSAGES.reset}
      </LoadingButton>
    </View>
  );
}
