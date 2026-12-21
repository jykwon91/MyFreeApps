import { FEASIBILITY_CHIP, STORY_STATUS_LABEL } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestLabels";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { areaChipLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestFormat";
import type { FeatureArea } from "@mygamingassistant/api-client/wow/types/featureRequests/featureArea";
import type { FeatureFeasibility } from "@mygamingassistant/api-client/wow/types/featureRequests/featureFeasibility";
import type { PublicStoryStatus } from "@mygamingassistant/api-client/wow/types/featureRequests/publicStoryStatus";
import { Chip, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { STORY_STATUS_TONE, SUGGEST_MESSAGES, SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";

interface StoryChipRowProps {
  /** Null for a story that isn't public yet (the submit result). */
  status: PublicStoryStatus | null;
  area: FeatureArea;
  topic: string | null;
  feasibility: FeatureFeasibility;
  /** "You asked": this phone sent the idea. */
  mine: boolean;
}

/** A story's first row: status, area (with topic), "can't build" / "waiting on data", and "You asked". Each chip is worded, never only coloured. */
export default function StoryChipRow({ status, area, topic, feasibility, mine }: StoryChipRowProps) {
  const { spacing } = useTheme();
  const feasibilityChip = FEASIBILITY_CHIP[feasibility];
  const areaLabel = areaChipLabel(area, topic);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }} testID={SUGGEST_TEST_IDS.storyChips}>
      {status !== null ? (
        <View accessibilityLabel={SUGGEST_MESSAGES.statusChip(STORY_STATUS_LABEL[status])} accessible>
          <Chip label={STORY_STATUS_LABEL[status]} tone={STORY_STATUS_TONE[status]} />
        </View>
      ) : null}
      <View accessibilityLabel={SUGGEST_MESSAGES.areaChip(areaLabel)} accessible>
        <Chip label={areaLabel} />
      </View>
      {feasibilityChip !== null ? <Chip label={feasibilityChip} tone="warning" /> : null}
      {mine ? <Chip label={SUGGEST_UI.youAsked} tone="accent" /> : null}
    </View>
  );
}
