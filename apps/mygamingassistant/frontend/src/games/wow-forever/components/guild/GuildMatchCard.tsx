import clsx from "clsx";
import { ArrowRight, Coins, ScrollText, Shirt, Sparkles } from "lucide-react";
import GuildMemberLink from "@/games/wow-forever/components/guild/GuildMemberLink";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import RecipeRef from "@/games/wow-forever/components/recipes/RecipeRef";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import RequirementBadge from "@/games/wow-forever/components/shared/RequirementBadge";
import { GUILD_HELP_SELF_MADE, GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { guideProfession } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { upgradeGainLabel } from "@mygamingassistant/api-client/wow/lib/guild/upgradeGainLabel";
import { matchReagentCost } from "@mygamingassistant/api-client/wow/lib/guild/matchReagentCost";
import { recipeProfession } from "@mygamingassistant/api-client/wow/lib/recipes/recipeProfession";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { GuildHelpPick } from "@mygamingassistant/api-client/wow/types/guild/guildHelpPick";
import type { GuildMatch } from "@mygamingassistant/api-client/wow/types/guild/guildMatch";

interface GuildMatchCardProps {
  match: GuildMatch;
  /** Null while prices are loading; undefined when prices aren't available. */
  prices: AuctionPrices | null | undefined;
  /** Set when a better option was passed over for the cost limit (its cost in copper, null when unknown). */
  skippedBest?: GuildHelpPick["skippedBest"];
}

/**
 * One help opportunity card: who can help, who gets helped, what slot,
 * the enchant or crafted item, its reagents with per-item AH prices, and a cost estimate.
 */
export default function GuildMatchCard({ match, prices, skippedBest = null }: GuildMatchCardProps) {
  const { crafter, beneficiary, slot, worn, proposed, type, upgrade } = match;

  const guide = guideProfession(crafter.profession_id);
  const prof = recipeProfession(guide);
  const cost = matchReagentCost(match, prices);

  const isGear = type === "gear";
  const selfMade = crafter.slug === beneficiary.slug;
  const upgradeLabel = upgrade ? upgradeGainLabel(upgrade) : null;

  return (
    <li className="rounded-lg border bg-card px-3 py-2 space-y-1.5" data-testid="guild-match-card">
      {/* Header: crafter → beneficiary with type badge */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-h-[44px]">
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
          <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground shrink-0">
            {guide && <GameIcon icon={professionIcon(guide)} size={16} alt="" />}
            {crafter.profession_name} {crafter.skill}/{crafter.max_skill}
          </span>
          <GuildMemberLink member={crafter} size="sm" />
        </span>
        {selfMade ? (
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm" data-testid="guild-match-self">
            <span className="text-xs text-muted-foreground shrink-0">lv {beneficiary.level} ·</span>
            {GUILD_HELP_SELF_MADE}
          </span>
        ) : (
          <>
            <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden />
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <GuildMemberLink member={beneficiary} size="sm" />
              <span className="text-xs text-muted-foreground shrink-0">lv {beneficiary.level}</span>
            </span>
          </>
        )}
        {upgradeLabel && (
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
            {upgradeLabel}
          </span>
        )}
      </div>

      {/* Slot: worn → proposed */}
      <div className="text-sm text-muted-foreground leading-snug">
        {isGear ? (
          <Shirt className="mr-1.5 -mt-0.5 inline h-4 w-4 text-primary" aria-label="Gear upgrade" />
        ) : (
          <Sparkles className="mr-1.5 -mt-0.5 inline h-4 w-4 text-primary" aria-label="Enchant" />
        )}
        <span className="font-medium text-foreground">{slot.slot_label}</span>
        {" — "}
        <ItemNameLink itemId={worn.item_id} name={worn.name} withIcon className="line-through" />
        {worn.item_level > 0 && <span className="text-xs"> (ilvl {worn.item_level})</span>}
        {" → "}
        {proposed.item_id !== null ? (
          <ItemNameLink itemId={proposed.item_id} name={proposed.name} withIcon className="font-medium text-foreground" />
        ) : (
          <RecipeRef profession={prof} spell={proposed.spell} name={proposed.name} className="font-medium text-foreground" />
        )}
        {isGear && proposed.item_level != null && (
          <span className="text-xs"> (ilvl {proposed.item_level})</span>
        )}
      </div>

      {proposed.needs && <RequirementBadge text={proposed.needs} />}

      {proposed.effect && (
        <p className="text-sm text-emerald-700 dark:text-emerald-400" data-testid="guild-match-effect">
          {proposed.effect}
        </p>
      )}

      {/* Recipe link */}
      <div className="flex items-center gap-1 text-sm">
        <ScrollText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <span className="text-muted-foreground">Recipe: </span>
        <RecipeRef profession={prof} spell={proposed.spell} name={proposed.name} iconSize={16} className="inline-flex items-center gap-1" />
      </div>

      {/* Reagents */}
      {proposed.reagents.length > 0 && (
        <ul className="text-sm space-y-0.5" aria-label={`Reagents for ${proposed.name}`}>
          {proposed.reagents.map((r) => {
            const unitPrice = prices?.byId.get(r.id)?.marketValue;
            return (
              <li key={r.id} className="flex items-center gap-1.5 text-muted-foreground">
                <span className="tabular-nums font-medium text-foreground">{r.count}×</span>
                <ItemNameLink itemId={r.id} name={r.name} withIcon />
                {unitPrice !== undefined && (
                  <span className="text-xs">{formatCost(unitPrice)} ea</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {skippedBest && (
        <p className="text-sm text-muted-foreground" data-testid="guild-match-skipped-best">
          {skippedBest.cost === null ? GUILD_HELP_TEXT.maxCostReplacedUnknown : GUILD_HELP_TEXT.maxCostReplaced(formatCost(skippedBest.cost))}
        </p>
      )}

      {/* Total cost */}
      {cost !== null && (
        <div className={clsx("flex items-center gap-1 text-sm font-medium", cost === 0 ? "text-muted-foreground" : "text-foreground")}>
          <Coins className="h-4 w-4 shrink-0 text-amber-500" aria-hidden />
          Est. cost:{" "}
          <span className="tabular-nums">{cost === 0 ? "free (self-farmed)" : formatCost(cost)}</span>
        </div>
      )}
    </li>
  );
}
