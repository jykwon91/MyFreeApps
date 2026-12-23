import { formatPrice } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { ENCHANT_APPLIER_TEXT } from "@mygamingassistant/api-client/wow/data/guild/enchantApplierConfig";
import type { EnchantApplier } from "@mygamingassistant/api-client/wow/types/guild/enchantApplier";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

/** Who hands out a quest or vendor enchant, or that nobody in the guild makes a kit. */
export default function GuildHelpApplier({ applier }: { applier: EnchantApplier }) {
  const { colors, spacing, fontSize } = useTheme();
  const { how, goldCopper } = applier;
  if (!how) return <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{ENCHANT_APPLIER_TEXT.nobodyMakesKit}</Text>;
  const from = how.type === "quest" ? ENCHANT_APPLIER_TEXT.questFrom : ENCHANT_APPLIER_TEXT.soldBy;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>
        {from} {ENCHANT_APPLIER_TEXT.npcs(how.npcs)} ({how.area}){how.standing ? `, ${ENCHANT_APPLIER_TEXT.standing(how.standing.rank, how.standing.faction)}` : ""}
      </Text>
      {goldCopper === null ? null : <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{ENCHANT_APPLIER_TEXT.cost(formatPrice(goldCopper), how.type)}</Text>}
    </View>
  );
}
