import { nodeColor } from "@mygamingassistant/api-client/wow/gathering/nodeColors";
import type { ResolvedNode } from "@mygamingassistant/api-client/wow/types/gathering/resolvedNode";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES } from "../../../constants/wowGathering";
import GatheringItemName from "./GatheringItemName";
import SkillColorTag from "./SkillColorTag";

interface GatheringNodeRowProps {
  resolved: ResolvedNode;
  /** Your skill; null = none typed, so no colour. */
  skill: number | null;
}

/** One node in the full table: where each colour starts, and its colour for you. */
export default function GatheringNodeRow({ resolved, skill }: GatheringNodeRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const t = resolved.thresholds;
  return (
    <View accessible style={{ gap: spacing.xs }}>
      <GatheringItemName itemId={resolved.node.itemId} name={resolved.node.node}>
        {resolved.node.rare ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GATHERING_MESSAGES.rare}</Text> : null}
        {skill !== null ? <SkillColorTag color={nodeColor(t, skill)} /> : null}
      </GatheringItemName>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        Orange {t.orange} · Yellow {t.yellow} · Green {t.green} · Gray {t.grey}
      </Text>
    </View>
  );
}
