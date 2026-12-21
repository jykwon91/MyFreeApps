import {
  SUBMIT_CANCEL_AFTER_MS,
  SUBMIT_STAGE,
  SUBMIT_STAGE_LINE,
  SUBMIT_TICK_MS,
} from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { submitStageAt } from "@mygamingassistant/api-client/wow/lib/featureRequests/submitStage";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import TextLink from "../shared/TextLink";

interface SuggestionProgressProps {
  /** When the send started (ms epoch). */
  since: number;
  onCancel: () => void;
}

/**
 * While an idea is read: a line that moves on as the wait grows ("Working out what you mean…", then "Checking if someone already
 * asked…"), read out as it changes, and a Cancel link once it's been a few seconds. The button already says "Reading your idea…".
 */
export default function SuggestionProgress({ since, onCancel }: SuggestionProgressProps) {
  const { colors, spacing, fontSize } = useTheme();
  const now = useNow(SUBMIT_TICK_MS);
  const elapsed = Math.max(0, now - since);
  const stage = submitStageAt(elapsed);
  const line = stage === SUBMIT_STAGE.reading ? undefined : SUBMIT_STAGE_LINE[stage];
  useAnnouncement(line, "polite", { onChangeOnly: true });
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.sm }} testID={SUGGEST_TEST_IDS.progress}>
      <Text style={{ flexShrink: 1, fontSize: fontSize.sm, color: colors.mutedForeground }}>{line}</Text>
      {elapsed >= SUBMIT_CANCEL_AFTER_MS ? <TextLink isAction isSmall label={SUGGEST_UI.cancel} onPress={onCancel} /> : null}
    </View>
  );
}
