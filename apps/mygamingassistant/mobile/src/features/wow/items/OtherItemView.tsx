import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import type { OtherItem } from "@mygamingassistant/api-client/wow/types/itemPages/otherItem";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import ItemHeader from "./ItemHeader";
import OtherItemBlock from "./OtherItemBlock";

interface OtherItemViewProps {
  itemId: number;
  item: OtherItem;
  clientBuild: string;
}

/** The page of a reward item that isn't gear: what it does and what it takes to buy it. */
export default function OtherItemView({ itemId, item, clientBuild }: OtherItemViewProps) {
  const { colors, fontSize } = useTheme();
  return (
    <>
      <ItemHeader itemId={itemId} line={ITEM_PAGE_COPY.otherSubtitle} name={item.name} quality={item.quality} />
      <OtherItemBlock item={item} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ITEM_PAGE_COPY.otherBuild(clientBuild)}</Text>
    </>
  );
}
