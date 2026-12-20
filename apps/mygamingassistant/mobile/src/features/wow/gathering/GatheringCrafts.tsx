import type { GatheringCrafts as Crafts } from "@mygamingassistant/api-client/wow/types/gathering/gatheringCrafts";
import type { MiningFile } from "@mygamingassistant/api-client/wow/types/gathering/miningFile";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { GATHERING_MESSAGES, GATHERING_TEST_IDS } from "../../../constants/wowGathering";
import FoldingSection from "../shared/FoldingSection";
import MiningSmeltRow from "./MiningSmeltRow";

interface GatheringCraftsProps {
  crafts: Crafts;
  file: MiningFile;
}

/** Smelting and camp items, folded shut: generated from the Forever client's Mining recipes. */
export default function GatheringCrafts({ crafts, file }: GatheringCraftsProps) {
  const { colors, fontSize } = useTheme();
  return (
    <FoldingSection actionLabel={crafts.title} summary={crafts.intro} testID={GATHERING_TEST_IDS.crafts} title={crafts.title}>
      {file.smelting.map((recipe) => (
        <MiningSmeltRow key={recipe.spell} recipe={recipe} where={GATHERING_MESSAGES.at(recipe.focus)} />
      ))}
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
        {GATHERING_MESSAGES.campItems}
      </Text>
      {file.camp.map((recipe) => (
        <MiningSmeltRow key={recipe.spell} recipe={recipe} where="" />
      ))}
    </FoldingSection>
  );
}
