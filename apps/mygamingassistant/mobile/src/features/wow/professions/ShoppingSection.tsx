import type { PriceBook } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { SHOPPING_TEXT } from "@mygamingassistant/api-client/wow/data/professions/crafting/shoppingText";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { ResolvedRouteEntry } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import SectionCard from "../shared/SectionCard";
import ShoppingList from "./ShoppingList";

interface ShoppingSectionProps {
  entries: readonly ResolvedRouteEntry[];
  skill: number | null;
  place: CraftPlace;
  professionLabel: string;
  note?: string;
  priceBook: PriceBook | null;
}

/** "Shopping list": what the route needs, so it can be gathered or bought in one go. */
export default function ShoppingSection({ entries, skill, place, professionLabel, note, priceBook }: ShoppingSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <SectionCard title={SHOPPING_TEXT.title}>
      <View style={{ gap: spacing.md }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>{SHOPPING_TEXT.intro}</Text>
        <ShoppingList entries={entries} note={note} place={place} priceBook={priceBook} professionLabel={professionLabel} skill={skill} />
      </View>
    </SectionCard>
  );
}
