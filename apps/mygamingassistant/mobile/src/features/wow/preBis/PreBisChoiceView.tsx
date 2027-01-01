import { PRE_BIS_COPY } from "@mygamingassistant/api-client/wow/data/preBis/preBisCopy";
import type { PreBisChoice } from "@mygamingassistant/api-client/wow/types/preBis/preBisChoice";
import type { PreBisPlan } from "@mygamingassistant/api-client/wow/types/preBis/preBisPlan";
import { isAuctionable } from "@mygamingassistant/api-client/wow/lib/itemPages/auctionable";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PRE_BIS_PICK_ICON_SIZE } from "../../../constants/wowPreBis";
import ItemNameWithIcon from "../items/ItemNameWithIcon";
import PreBisBuyLine from "./PreBisBuyLine";
import PreBisWayLine from "./PreBisWayLine";

/** An item with every way to get it. */
export default function PreBisChoiceView({ choice, plan, withName = true }: { choice: PreBisChoice; plan: PreBisPlan; /** False where the item has just been named above. */ withName?: boolean }) {
  const { colors, spacing, fontSize } = useTheme();
  const { item } = choice.ranked;
  const isBuyable = isAuctionable(choice.bind);
  return (
    <View style={{ gap: spacing.sm }}>
      {withName ? <ItemNameWithIcon itemId={item.id} name={item.name} size={PRE_BIS_PICK_ICON_SIZE} /> : null}
      {choice.ways.length === 0 ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{PRE_BIS_COPY.noWayKnown}</Text> : null}
      {choice.ways.map((way, index) => (
        <PreBisWayLine buyable={isBuyable} itemId={item.id} key={`${way.kind}-${index}`} plan={plan} way={way} />
      ))}
      <PreBisBuyLine bind={choice.bind} itemId={item.id} />
    </View>
  );
}
