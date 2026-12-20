import { CLASSIC_RULE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import type { ResolvedNode } from "@mygamingassistant/api-client/wow/types/gathering/resolvedNode";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES, GATHERING_TEST_IDS } from "../../../constants/wowGathering";
import FoldingSection from "../shared/FoldingSection";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import GatheringNodeRow from "./GatheringNodeRow";

interface GatheringNodeTableProps {
  nodes: readonly ResolvedNode[];
  skill: number | null;
  /** "Ore". */
  nodeLabel: string;
}

/** Every node and the skill each colour starts at, folded shut: the bands above already name the ones you need. */
export default function GatheringNodeTable({ nodes, skill, nodeLabel }: GatheringNodeTableProps) {
  const { colors, spacing, fontSize } = useTheme();
  const title = GATHERING_MESSAGES.nodeTableTitle(nodeLabel);
  return (
    <FoldingSection actionLabel={title} summary={GATHERING_MESSAGES.inAll(nodes.length)} testID={GATHERING_TEST_IDS.nodeTable} title={title}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GATHERING_MESSAGES.orangeNote}</Text>
        <ProvenanceBadge provenance={PROVENANCE.client} />
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{GATHERING_MESSAGES.easierColorsNote}</Text>
        <ProvenanceBadge {...CLASSIC_RULE_TAG} />
      </View>
      {nodes.map((resolved) => (
        <GatheringNodeRow key={resolved.node.node} resolved={resolved} skill={skill} />
      ))}
    </FoldingSection>
  );
}
