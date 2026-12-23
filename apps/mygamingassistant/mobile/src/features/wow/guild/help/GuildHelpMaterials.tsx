import { GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { CraftReagent } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES } from "../../../../constants/wowGuild";
import ItemNameWithIcon from "../../items/ItemNameWithIcon";
import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";

interface GuildHelpMaterialsProps {
  /** What the materials make. */
  name: string;
  reagents: readonly CraftReagent[];
  /** Null while prices load, or when they failed: each reagent then says it has no price. */
  prices: AuctionPrices | null;
}

/** A craft's reagents, each with its auction price, or "No auction price" (never 0). */
export default function GuildHelpMaterials({ name, reagents, prices }: GuildHelpMaterialsProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View accessibilityLabel={GUILD_HELP_TEXT.reagentsFor(name)} accessibilityRole="list" style={{ gap: spacing.xs }}>
      {reagents.map((reagent) => {
        const unitPrice = prices?.byId.get(reagent.id)?.marketValue;
        return (
          <View key={reagent.id} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{reagent.count}×</Text>
            <ItemNameWithIcon isInline itemId={reagent.id} name={reagent.name} size={GUILD_ICON_SIZES.profession} />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{unitPrice === undefined ? GUILD_HELP_PHONE_COPY.noPrice : GUILD_HELP_TEXT.reagentPrice(formatCost(unitPrice))}</Text>
          </View>
        );
      })}
    </View>
  );
}
