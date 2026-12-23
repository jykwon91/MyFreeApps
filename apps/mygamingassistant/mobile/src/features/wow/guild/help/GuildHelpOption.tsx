import { ENCHANT_APPLIER_TEXT } from "@mygamingassistant/api-client/wow/data/guild/enchantApplierConfig";
import { GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";
import { matchCost, matchCostText } from "@mygamingassistant/api-client/wow/lib/guild/matchCost";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { GuildMatch } from "@mygamingassistant/api-client/wow/types/guild/guildMatch";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import ItemNameWithIcon from "../../items/ItemNameWithIcon";
import GuildHelpApplier from "./GuildHelpApplier";
import GuildHelpCrafter from "./GuildHelpCrafter";
import GuildHelpFold from "./GuildHelpFold";
import GuildHelpGains from "./GuildHelpGains";
import GuildHelpMaterials from "./GuildHelpMaterials";
import GuildHelpRecipeName from "./GuildHelpRecipeName";
import GuildHelpResistance from "./GuildHelpResistance";
import GuildHelpSimDetails from "./GuildHelpSimDetails";

interface GuildHelpOptionProps {
  match: GuildMatch;
  /** "Best" or "2nd best". */
  label: string;
  /** Names this option's folds in the list's open set. */
  foldKey: string;
  /** Null while prices load or when they failed. */
  prices: AuctionPrices | null;
  sameGain?: boolean;
}

/** One thing for a slot: what it is, what it gains over the worn item, who makes or hands it out and what it costs; the recipe, the simulation's assumptions and the materials are under "Details". */
export default function GuildHelpOption({ match, label, foldKey, prices, sameGain = false }: GuildHelpOptionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { crafter, applier, beneficiary, proposed, sim } = match;
  // A kit nobody makes still has a recipe to link; a quest or vendor enchant has none.
  const professionId = crafter?.profession_id ?? applier?.craft?.professionId;
  const cost = matchCost(match, prices);
  const hasDetails = sim !== null || proposed.reagents.length > 0 || (proposed.item_id !== null && professionId !== undefined);
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  return (
    <View accessibilityLabel={label} accessibilityRole="summary" style={{ gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm }} testID={GUILD_TEST_IDS.helpOption}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.xs }}>
        <Text style={{ fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>{label}</Text>
        {sameGain ? <Chip label={GUILD_HELP_TEXT.sameGain} /> : null}
        {applier && !applier.confirmed ? <Chip label={ENCHANT_APPLIER_TEXT.unconfirmed} tone="warning" /> : null}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
        {proposed.item_id !== null ? (
          <ItemNameWithIcon isInline itemId={proposed.item_id} name={proposed.name} size={GUILD_ICON_SIZES.profession} />
        ) : (
          <GuildHelpRecipeName name={proposed.name} professionId={professionId} spell={proposed.spell} />
        )}
        {proposed.item_level === null ? null : <Text style={small}>{GUILD_HELP_TEXT.itemLevel(proposed.item_level)}</Text>}
      </View>
      {sim?.resistance ? <GuildHelpResistance resistance={sim.resistance} /> : null}
      <GuildHelpGains match={match} />
      {proposed.effect ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{proposed.effect}</Text> : null}
      {proposed.needs ? <Text style={small}>{proposed.needs}</Text> : null}
      {crafter ? <GuildHelpCrafter crafter={crafter} isSelfMade={crafter.slug === beneficiary.slug} /> : applier ? <GuildHelpApplier applier={applier} /> : null}
      {cost ? (
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: cost.kind === "copper" ? colors.foreground : colors.mutedForeground }}>
          {GUILD_HELP_TEXT.estimatedCost} {matchCostText(cost)}
        </Text>
      ) : null}
      {hasDetails ? (
        <GuildHelpFold foldKey={`${foldKey}:details`} label={GUILD_HELP_PHONE_COPY.details}>
          <View style={{ gap: spacing.sm }}>
            {proposed.item_id !== null && professionId !== undefined ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
                <Text style={small}>{GUILD_HELP_PHONE_COPY.recipeLabel}:</Text>
                <GuildHelpRecipeName name={proposed.name} professionId={professionId} spell={proposed.spell} />
              </View>
            ) : null}
            {sim ? <GuildHelpSimDetails foldKey={foldKey} needs={proposed.needs} sim={sim} /> : null}
            {proposed.reagents.length > 0 ? <GuildHelpMaterials name={proposed.name} prices={prices} reagents={proposed.reagents} /> : null}
          </View>
        </GuildHelpFold>
      ) : null}
    </View>
  );
}
