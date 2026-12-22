import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { itemDetailLine } from "@mygamingassistant/api-client/wow/lib/ask/askCardText";
import type { AskItemsCard } from "@mygamingassistant/api-client/wow/types/ask/askItemsCard";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ASK_ICON_SIZE } from "../../../../constants/wowAsk";
import ItemNameWithIcon from "../../items/ItemNameWithIcon";
import AskCard from "./AskCard";

/** Items by name, each with its icon, opening its details. */
export default function ItemsCard({ card }: { card: AskItemsCard }) {
  const { colors, spacing, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <AskCard>
      {card.items.map((item) => (
        <View key={item.id} style={{ gap: spacing.xs }}>
          <ItemNameWithIcon itemId={item.id} name={item.name} size={ASK_ICON_SIZE} />
          <Text style={muted}>{itemDetailLine(item)}</Text>
        </View>
      ))}
      {card.total > card.items.length ? <Text style={muted}>{ASK_COPY.itemsMore(card.total, card.items.length)}</Text> : null}
    </AskCard>
  );
}
