import type { FarmLine } from "@mygamingassistant/api-client/wow/types/gold/farmLine";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GOLD_TEST_IDS } from "../../../constants/wowGold";
import { farmLineSegments } from "../../../utils/farmLineSegments";
import GoldFarmItem from "./GoldFarmItem";
import GoldFarmWords from "./GoldFarmWords";

/**
 * One line of a farm card: the words, the item with its icon, then the rest. A line the item doesn't fit beside carries on under it,
 * so the icon never ends up alone at the edge of a sentence.
 */
export default function GoldFarmLine({ line }: { line: FarmLine }) {
  const { spacing } = useTheme();
  const { before, item, after } = farmLineSegments(line);
  const isMuted = line.muted === true;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.xs }} testID={GOLD_TEST_IDS.farmLine}>
      <GoldFarmWords isMuted={isMuted} parts={before} />
      {item ? <GoldFarmItem isStrong={item.strong === true} item={item.item} /> : null}
      <GoldFarmWords isMuted={isMuted} parts={after} />
    </View>
  );
}
