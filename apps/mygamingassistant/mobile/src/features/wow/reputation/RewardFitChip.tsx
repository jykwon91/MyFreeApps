import type { RewardFit } from "@mygamingassistant/api-client/wow/types/reputation/rewardFit";
import { REWARD_TAG, type RewardTag } from "@mygamingassistant/api-client/wow/types/reputation/rewardTag";
import { Chip, type ChipTone } from "@platform/mobile";
import { View } from "react-native";
import { REPUTATION_MESSAGES, REPUTATION_TEST_IDS } from "../../../constants/wowReputation";

const TAG_TONE: Readonly<Record<RewardTag, ChipTone>> = {
  [REWARD_TAG.class]: "accent",
  [REWARD_TAG.profession]: "success",
  [REWARD_TAG.general]: "info",
  [REWARD_TAG.other]: "neutral",
};

/** "Warlock" / "Tailoring" / "Anyone" / "Not for you", read with why. */
export default function RewardFitChip({ fit }: { fit: RewardFit }) {
  return (
    <View accessible accessibilityLabel={REPUTATION_MESSAGES.fitLabel(fit.label, fit.reason)} testID={REPUTATION_TEST_IDS.fit}>
      <Chip label={fit.label} tone={TAG_TONE[fit.tag]} />
    </View>
  );
}
