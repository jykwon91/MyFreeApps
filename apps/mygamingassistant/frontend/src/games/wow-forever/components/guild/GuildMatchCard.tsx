import { Shirt, Sparkles } from "lucide-react";
import GuildMatchOptionRow from "@/games/wow-forever/components/guild/GuildMatchOptionRow";
import GuildSimAssumptions from "@/games/wow-forever/components/guild/GuildSimAssumptions";
import GuildSimNotCompared from "@/games/wow-forever/components/guild/GuildSimNotCompared";
import GuildMemberLink from "@/games/wow-forever/components/guild/GuildMemberLink";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import { ENCHANT_APPLIER_TEXT } from "@mygamingassistant/api-client/wow/data/guild/enchantApplierConfig";
import { GUILD_HELP_TEXT, HELP_KIND_LABELS } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { simSourceNames } from "@mygamingassistant/api-client/wow/lib/guild/sim/simSourceNames";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { GuildHelpPick } from "@mygamingassistant/api-client/wow/types/guild/guildHelpPick";

interface GuildMatchCardProps {
  pick: GuildHelpPick;
  /** Null while prices are loading; undefined when prices aren't available. */
  prices: AuctionPrices | null | undefined;
}

/** One member's slot: who it is and what they wear, then the best and second best things for it. */
export default function GuildMatchCard({ pick, prices }: GuildMatchCardProps) {
  const { best, second, sameGain, notSimulated = [] } = pick;
  const { beneficiary, slot, worn, type } = best;
  const KindIcon = type === "gear" ? Shirt : Sparkles;

  return (
    <li className="rounded-lg border bg-card px-3 py-2 space-y-2" data-testid="guild-match-card">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <GuildMemberLink member={beneficiary} size="sm" />
        <span className="text-xs text-muted-foreground">{GUILD_HELP_TEXT.level(beneficiary.level)}</span>
        <span className="text-sm font-medium">{slot.slot_label}</span>
        <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold">
          <KindIcon className="h-3.5 w-3.5 text-primary" aria-hidden />
          {HELP_KIND_LABELS[type]}
        </span>
        {best.sim && (
          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold" data-testid="guild-match-simulated">
            {GUILD_SIM_TEXT.tag}
          </span>
        )}
      </div>
      <p className="text-sm text-muted-foreground leading-snug" data-testid="guild-match-worn">
        {worn ? (
          <>
            {GUILD_HELP_TEXT.wearing} <ItemNameLink itemId={worn.item_id} name={worn.name} withIcon />
            {worn.item_level > 0 && <span className="text-xs">{` ${GUILD_HELP_TEXT.itemLevel(worn.item_level)}`}</span>}
          </>
        ) : (
          GUILD_SIM_TEXT.nothingWorn
        )}
      </p>

      {best.sim?.memberAssumptions.map((assumption) => (
        <p key={assumption} className="break-words text-xs text-muted-foreground" data-testid="guild-match-member-assumption">
          {GUILD_SIM_TEXT.assumes}: {assumption}
        </p>
      ))}

      {best.sim && (
        <GuildSimAssumptions
          summary={GUILD_SIM_TEXT.assumedByWorn(simSourceNames(best.sim.wornAssumed))}
          gained={best.sim.wornAssumed}
        />
      )}

      <GuildMatchOptionRow key={best.proposed.spell} match={best} label={GUILD_HELP_TEXT.best} prices={prices} />
      {second ? (
        <GuildMatchOptionRow
          key={second.proposed.spell}
          match={second}
          label={GUILD_HELP_TEXT.secondBest}
          prices={prices}
          sameGain={sameGain}
          collapseMaterials
        />
      ) : (
        <p className="border-t pt-2 text-sm text-muted-foreground" data-testid="guild-match-no-second">
          {GUILD_HELP_TEXT.noOtherOption}
        </p>
      )}
      {notSimulated.length > 0 && (
        <p className="text-xs text-muted-foreground" data-testid="guild-match-not-simulated">
          {ENCHANT_APPLIER_TEXT.notSimulated}: {notSimulated.join(", ")}
        </p>
      )}
      {best.sim && <GuildSimNotCompared label={GUILD_SIM_TEXT.notCompared} crafts={best.sim.notCompared} />}
    </li>
  );
}
