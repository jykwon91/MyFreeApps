import { NO_SOURCE_TRAINERS_TAG } from "@mygamingassistant/api-client/wow/data/provenance/noSourceTags";
import { orderRankTrainers } from "@mygamingassistant/api-client/wow/data/professions/rankTrainers";
import type { RankTrainer } from "@mygamingassistant/api-client/wow/data/professions/rankTrainerTypes";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { RANK_COPY, RANK_TRAINERS_SHOWN } from "../../../constants/wowRank";
import ProvenanceBadge from "./ProvenanceBadge";
import TrainerLine from "./TrainerLine";

interface RankTrainerListProps {
  /** "Journeyman Tailoring": names the list for a screen reader. */
  label: string;
  trainers: readonly RankTrainer[];
  /** The player's zone; a trainer there is listed first. */
  zoneId: number | null;
}

/** Everyone who teaches a rank to your faction: the first few, then "Show all N trainers", and where the list comes from. */
export default function RankTrainerList({ label, trainers, zoneId }: RankTrainerListProps) {
  const { colors, fontSize } = useTheme();
  const [isExpanded, setIsExpanded] = useState(false);
  const ordered = orderRankTrainers(trainers, zoneId);
  const shown = isExpanded ? ordered : ordered.slice(0, RANK_TRAINERS_SHOWN);
  return (
    <View accessibilityLabel={RANK_COPY.trainersLabel(label)}>
      {shown.map((npc) => (
        <TrainerLine key={npc.npcId} npc={npc} />
      ))}
      {ordered.length > RANK_TRAINERS_SHOWN ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: isExpanded }}
          onPress={() => setIsExpanded(!isExpanded)}
          style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}
        >
          <Text style={{ fontSize: fontSize.sm, color: colors.primary }}>{isExpanded ? RANK_COPY.showFewer : RANK_COPY.showAll(ordered.length)}</Text>
        </Pressable>
      ) : null}
      <ProvenanceBadge {...NO_SOURCE_TRAINERS_TAG} />
    </View>
  );
}
