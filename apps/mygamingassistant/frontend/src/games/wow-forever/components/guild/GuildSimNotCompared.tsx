import { useState } from "react";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import RecipeRef from "@/games/wow-forever/components/recipes/RecipeRef";
import { GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_SIM_TEXT, SIM_NOT_COMPARED_SHOWN } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { guideProfession } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { recipeProfession } from "@mygamingassistant/api-client/wow/lib/recipes/recipeProfession";
import type { SimNotComparedCraft } from "@mygamingassistant/api-client/wow/types/guild/sim/simNotComparedCraft";

interface GuildSimNotComparedProps {
  /** Read before the names: "Not compared...", or the slot. */
  label: string;
  crafts: readonly SimNotComparedCraft[];
}

/** The crafts for a slot the sim can't run: the first few named, the rest behind a button. */
export default function GuildSimNotCompared({ label, crafts }: GuildSimNotComparedProps) {
  const [open, setOpen] = useState(false);
  if (crafts.length === 0) return null;
  const shown = open ? crafts : crafts.slice(0, SIM_NOT_COMPARED_SHOWN);
  return (
    <div className="text-xs text-amber-700 dark:text-amber-400" data-testid="guild-sim-not-compared">
      <p className="font-medium">{label}:</p>
      <ul className="space-y-1">
        {shown.map((craft) => (
          <li key={craft.spell} className="break-words">
            {craft.itemId !== null ? (
              <ItemNameLink itemId={craft.itemId} name={craft.name} withIcon />
            ) : (
              <RecipeRef
                profession={recipeProfession(guideProfession(craft.professionId))}
                spell={craft.spell}
                name={craft.name}
                iconSize={16}
                className="inline-flex items-center gap-1"
              />
            )}
            {craft.itemLevel !== null && <span>{` ${GUILD_HELP_TEXT.itemLevel(craft.itemLevel)}`}</span>}
          </li>
        ))}
      </ul>
      {crafts.length > SIM_NOT_COMPARED_SHOWN && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-[44px] font-medium underline">
          {open ? GUILD_SIM_TEXT.showFewer : GUILD_SIM_TEXT.showAll(crafts.length)}
        </button>
      )}
    </div>
  );
}
