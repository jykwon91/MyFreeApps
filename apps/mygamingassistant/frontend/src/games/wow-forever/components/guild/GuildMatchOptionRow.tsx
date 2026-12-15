import clsx from "clsx";
import { Coins, ScrollText } from "lucide-react";
import GuildMatchSimDetails from "@/games/wow-forever/components/guild/GuildMatchSimDetails";
import GuildMatchMaterials from "@/games/wow-forever/components/guild/GuildMatchMaterials";
import GuildApplierSource from "@/games/wow-forever/components/guild/GuildApplierSource";
import GuildMatchCrafterLine from "@/games/wow-forever/components/guild/GuildMatchCrafterLine";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import RecipeRef from "@/games/wow-forever/components/recipes/RecipeRef";
import RequirementBadge from "@/games/wow-forever/components/shared/RequirementBadge";
import { ENCHANT_APPLIER_TEXT } from "@mygamingassistant/api-client/wow/data/guild/enchantApplierConfig";
import { GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { guideProfession } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { isSmallGain } from "@mygamingassistant/api-client/wow/lib/guild/isSmallGain";
import { matchReagentCost } from "@mygamingassistant/api-client/wow/lib/guild/matchReagentCost";
import { upgradeGainLabel } from "@mygamingassistant/api-client/wow/lib/guild/upgradeGainLabel";
import { recipeProfession } from "@mygamingassistant/api-client/wow/lib/recipes/recipeProfession";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { GuildMatch } from "@mygamingassistant/api-client/wow/types/guild/guildMatch";

interface GuildMatchOptionRowProps {
  match: GuildMatch;
  /** "Best" or "2nd best". */
  label: string;
  /** Null while prices are loading; undefined when prices aren't available. */
  prices: AuctionPrices | null | undefined;
  sameGain?: boolean;
  /** Keeps the reagents behind a "Show materials" button. */
  collapseMaterials?: boolean;
}

/** One thing for a slot: what it is, what it gains over the worn item, who makes or hands it out and what it costs. */
export default function GuildMatchOptionRow({ match, label, prices, sameGain = false, collapseMaterials = false }: GuildMatchOptionRowProps) {
  const { crafter, applier, beneficiary, proposed, upgrade, sim } = match;
  // A kit nobody makes still has a recipe to link; a quest or vendor enchant has none.
  const professionId = crafter?.profession_id ?? applier?.craft?.professionId;
  const prof = professionId === undefined ? null : recipeProfession(guideProfession(professionId));
  // A vendor enchant with no turn-ins costs its price, not "free".
  const cost = applier && proposed.reagents.length === 0 ? null : matchReagentCost(match, prices);

  let costText: string | null = null;
  if (cost === 0) costText = GUILD_HELP_TEXT.freeCost;
  else if (cost !== null) costText = formatCost(cost);
  else if (prices && proposed.reagents.length > 0) costText = GUILD_HELP_TEXT.unknownCost;

  return (
    <div className="space-y-1.5 border-t pt-2 text-sm" role="group" aria-label={label} data-testid="guild-match-option">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold">{label}</span>
        {sameGain && (
          <span className="rounded border px-1.5 py-0.5 text-xs text-muted-foreground" data-testid="guild-match-same-gain">
            {GUILD_HELP_TEXT.sameGain}
          </span>
        )}
        {applier && !applier.confirmed && (
          <span className="rounded border border-amber-500/60 px-1.5 py-0.5 text-xs font-medium" data-testid="guild-match-unconfirmed">
            {ENCHANT_APPLIER_TEXT.unconfirmed}
          </span>
        )}
      </div>

      <div className="leading-snug">
        {proposed.item_id !== null || !prof ? (
          <ItemNameLink itemId={proposed.item_id!} name={proposed.name} withIcon className="font-medium" />
        ) : (
          <RecipeRef profession={prof} spell={proposed.spell} name={proposed.name} iconSize={16} className="inline-flex items-center gap-1 font-medium" />
        )}
        {proposed.item_level != null && <span className="text-xs text-muted-foreground"> (ilvl {proposed.item_level})</span>}
      </div>

      {upgrade && (
        <span
          className={clsx(
            "inline-block rounded-full px-2 py-0.5 text-xs font-semibold",
            isSmallGain(upgrade) ? "bg-muted text-muted-foreground" : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
          )}
          data-testid="guild-match-gain"
        >
          {upgradeGainLabel(upgrade)}
        </span>
      )}
      {sim && <GuildMatchSimDetails sim={sim} needs={proposed.needs} />}
      {proposed.effect && (
        <p className="text-emerald-700 dark:text-emerald-400" data-testid="guild-match-effect">
          {proposed.effect}
        </p>
      )}
      {proposed.needs && <RequirementBadge text={proposed.needs} />}

      {crafter ? (
        <GuildMatchCrafterLine crafter={crafter} selfMade={crafter.slug === beneficiary.slug} />
      ) : (
        applier && <GuildApplierSource applier={applier} />
      )}

      {/* An enchant's name above is already its recipe link; a gear craft's or kit's name opens the item. */}
      {proposed.item_id !== null && prof && (
        <div className="flex items-center gap-1">
          <ScrollText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="text-muted-foreground">Recipe: </span>
          <RecipeRef profession={prof} spell={proposed.spell} name={proposed.name} iconSize={16} className="inline-flex items-center gap-1" />
        </div>
      )}

      {costText !== null && (
        <div className={clsx("flex items-center gap-1 font-medium", cost ? "text-foreground" : "text-muted-foreground")} data-testid="guild-match-cost">
          <Coins className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
          {GUILD_HELP_TEXT.estimatedCost} <span className="tabular-nums">{costText}</span>
        </div>
      )}

      {proposed.reagents.length > 0 && (
        <GuildMatchMaterials name={proposed.name} reagents={proposed.reagents} prices={prices} collapsible={collapseMaterials} />
      )}
    </div>
  );
}
