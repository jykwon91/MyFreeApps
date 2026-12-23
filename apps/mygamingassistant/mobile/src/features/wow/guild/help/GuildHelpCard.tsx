import { ENCHANT_APPLIER_TEXT } from "@mygamingassistant/api-client/wow/data/guild/enchantApplierConfig";
import { GUILD_HELP_TEXT, HELP_KIND_LABELS } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { helpPickKey } from "@mygamingassistant/api-client/wow/lib/guild/helpRanking";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { simSourceNames } from "@mygamingassistant/api-client/wow/lib/guild/sim/simSourceNames";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { GuildHelpPick } from "@mygamingassistant/api-client/wow/types/guild/guildHelpPick";
import { Chip, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES, GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import ItemNameWithIcon from "../../items/ItemNameWithIcon";
import GuildMemberName from "../GuildMemberName";
import GuildHelpAssumed from "./GuildHelpAssumed";
import GuildHelpFold from "./GuildHelpFold";
import GuildHelpNotCompared from "./GuildHelpNotCompared";
import GuildHelpOption from "./GuildHelpOption";

interface GuildHelpCardProps {
  pick: GuildHelpPick;
  /** Null while prices load or when they failed. */
  prices: AuctionPrices | null;
}

/** One member's slot: who it is and what they wear, then the best and second best things for it (the 2nd best folded to one line). */
export default function GuildHelpCard({ pick, prices }: GuildHelpCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { best, second, sameGain, notSimulated = [] } = pick;
  const { beneficiary, slot, worn, type } = best;
  const key = helpPickKey(pick);
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  return (
    <View
      accessibilityLabel={GUILD_HELP_PHONE_COPY.cardLabel(memberFullName(beneficiary), slot.slot_label, HELP_KIND_LABELS[type])}
      accessibilityRole="summary"
      style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={GUILD_TEST_IDS.helpCard}
    >
      <View style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
          <GuildMemberName member={beneficiary} />
          <Text style={small}>{GUILD_HELP_TEXT.level(beneficiary.level)}</Text>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm, rowGap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{slot.slot_label}</Text>
          <Chip label={HELP_KIND_LABELS[type]} tone="neutral" />
          {best.sim ? <Chip label={GUILD_SIM_TEXT.tag} tone="info" /> : null}
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm }}>
        {worn ? (
          <>
            <Text style={small}>{GUILD_HELP_TEXT.wearing}</Text>
            <ItemNameWithIcon isInline itemId={worn.item_id} name={worn.name} size={GUILD_ICON_SIZES.profession} />
            {worn.item_level > 0 ? <Text style={small}>{GUILD_HELP_TEXT.itemLevel(worn.item_level)}</Text> : null}
          </>
        ) : (
          <Text style={small}>{GUILD_SIM_TEXT.nothingWorn}</Text>
        )}
      </View>
      {best.sim?.memberAssumptions.map((assumption) => (
        <Text key={assumption} style={small}>
          {GUILD_SIM_TEXT.assumes}: {assumption}
        </Text>
      ))}
      {best.sim ? <GuildHelpAssumed foldKey={`${key}:worn`} gained={best.sim.wornAssumed} summary={GUILD_SIM_TEXT.assumedByWorn(simSourceNames(best.sim.wornAssumed))} /> : null}
      <GuildHelpOption foldKey={`${key}:best:${best.proposed.spell}`} label={GUILD_HELP_TEXT.best} match={best} prices={prices} />
      {second ? (
        <GuildHelpFold foldKey={`${key}:second:${second.proposed.spell}`} label={GUILD_HELP_PHONE_COPY.secondBest(second.proposed.name)}>
          <GuildHelpOption foldKey={`${key}:second:${second.proposed.spell}`} label={GUILD_HELP_TEXT.secondBest} match={second} prices={prices} sameGain={sameGain} />
        </GuildHelpFold>
      ) : (
        <Text style={{ ...small, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm }}>{GUILD_HELP_TEXT.noOtherOption}</Text>
      )}
      {notSimulated.length > 0 ? (
        <Text style={small}>
          {ENCHANT_APPLIER_TEXT.notSimulated}: {notSimulated.join(", ")}
        </Text>
      ) : null}
      {best.sim ? <GuildHelpNotCompared crafts={best.sim.notCompared} foldKey={`${key}:notCompared`} label={GUILD_SIM_TEXT.notCompared} /> : null}
    </View>
  );
}
