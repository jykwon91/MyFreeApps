import { MapPin } from "lucide-react";
import { ENCHANT_APPLIER_TEXT } from "@mygamingassistant/api-client/wow/data/guild/enchantApplierConfig";
import { formatPrice } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import type { EnchantApplier } from "@mygamingassistant/api-client/wow/types/guild/enchantApplier";

interface GuildApplierSourceProps {
  applier: EnchantApplier;
}

/** Who hands out a quest or vendor enchant, or that nobody in the guild makes a kit. */
export default function GuildApplierSource({ applier }: GuildApplierSourceProps) {
  const { how, goldCopper } = applier;
  if (!how) {
    return <p data-testid="guild-match-nobody">{ENCHANT_APPLIER_TEXT.nobodyMakesKit}</p>;
  }
  const from = how.type === "quest" ? ENCHANT_APPLIER_TEXT.questFrom : ENCHANT_APPLIER_TEXT.soldBy;
  return (
    <div className="space-y-0.5" data-testid="guild-match-source">
      <p className="flex items-start gap-1">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <span>
          {from} {ENCHANT_APPLIER_TEXT.npcs(how.npcs)} ({how.area})
          {how.standing && `, ${ENCHANT_APPLIER_TEXT.standing(how.standing.rank, how.standing.faction)}`}
        </span>
      </p>
      {goldCopper !== null && <p className="text-muted-foreground">{ENCHANT_APPLIER_TEXT.cost(formatPrice(goldCopper), how.type)}</p>}
    </div>
  );
}
