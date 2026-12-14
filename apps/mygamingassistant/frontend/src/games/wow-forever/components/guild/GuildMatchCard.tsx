import { Shirt, Sparkles } from "lucide-react";
import GuildMatchOptionRow from "@/games/wow-forever/components/guild/GuildMatchOptionRow";
import GuildSimAssumptions from "@/games/wow-forever/components/guild/GuildSimAssumptions";
import GuildSimNotCompared from "@/games/wow-forever/components/guild/GuildSimNotCompared";
import GuildMemberLink from "@/games/wow-forever/components/guild/GuildMemberLink";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import { GUILD_HELP_TEXT, HELP_KIND_LABELS } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { simSourceNames } from "@mygamingassistant/api-client/wow/lib/guild/sim/simSourceNames";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { GuildHelpPick } from "@mygamingassistant/api-client/wow/types/guild/guildHelpPick";

interface GuildMatchCardProps {
  pick: GuildHelpPick;
  /** Null while prices are loading; undefined when prices aren't available. */
  prices: AuctionPrices | null | undefined;
  /** The cost limit the pick was made under, in gold; null when none applies. */
  limitGold: number | null;
}

/** One member's slot: who it is and what they wear, then the best and second best things to make for it. */
export default function GuildMatchCard({ pick, prices, limitGold }: GuildMatchCardProps) {
  const { best, second, sameGain, skippedBest } = pick;
  const { beneficiary, slot, worn, type } = best;
  const KindIcon = type === "gear" ? Shirt : Sparkles;
  const bestLabel = limitGold === null ? GUILD_HELP_TEXT.best : GUILD_HELP_TEXT.bestWithin(limitGold);
  const secondLabel = limitGold === null ? GUILD_HELP_TEXT.secondBest : GUILD_HELP_TEXT.secondWithin(limitGold);

  return (
    <li className="rounded-lg border bg-card px-3 py-2 space-y-2" data-testid="guild-match-card">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <GuildMemberLink member={beneficiary} size="sm" />
        <span className="text-xs text-muted-foreground">lv {beneficiary.level}</span>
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
            {worn.item_level > 0 && <span className="text-xs"> (ilvl {worn.item_level})</span>}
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

      {skippedBest && (
        <p className="text-sm text-muted-foreground" data-testid="guild-match-skipped-best">
          {skippedBest.cost === null ? GUILD_HELP_TEXT.maxCostReplacedUnknown : GUILD_HELP_TEXT.maxCostReplaced(formatCost(skippedBest.cost))}
        </p>
      )}

      <GuildMatchOptionRow key={best.proposed.spell} match={best} label={bestLabel} prices={prices} />
      {second ? (
        <GuildMatchOptionRow
          key={second.proposed.spell}
          match={second}
          label={secondLabel}
          prices={prices}
          sameGain={sameGain}
          collapseMaterials
        />
      ) : (
        <p className="border-t pt-2 text-sm text-muted-foreground" data-testid="guild-match-no-second">
          {limitGold === null ? GUILD_HELP_TEXT.noOtherOption : GUILD_HELP_TEXT.noSecondWithin(limitGold)}
        </p>
      )}
      {best.sim && <GuildSimNotCompared label={GUILD_SIM_TEXT.notCompared} crafts={best.sim.notCompared} />}
    </li>
  );
}
