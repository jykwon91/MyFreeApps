import { GUILD_RESIST_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import type { ResistFight } from "@mygamingassistant/api-client/wow/types/guild/sim/resistFight";

/** The boss fight a school is judged in: its spells and, on request, where each number comes from. */
export default function GuildResistFight({ fight }: { fight: ResistFight }) {
  return (
    <div className="space-y-1 text-sm" data-testid="guild-resist-fight">
      <p className="font-medium">{GUILD_RESIST_TEXT.fight(fight.boss, fight.raid)}</p>
      <p className="text-muted-foreground">{fight.why}</p>
      <ul className="space-y-0.5">
        {fight.hits.map((hit) => (
          <li key={hit.spellId} className="break-words">
            {hit.name}: {GUILD_RESIST_TEXT.hitDamage(hit.min, hit.max)}
            {hit.who === "tank" && ` (${GUILD_RESIST_TEXT.tankOnly})`}
          </li>
        ))}
      </ul>
      <details className="text-xs text-muted-foreground">
        <summary className="flex min-h-[44px] cursor-pointer items-center font-medium">{GUILD_RESIST_TEXT.sources}</summary>
        <ul className="space-y-1">
          {fight.hits.map((hit) => (
            <li key={hit.spellId} className="break-words">
              {hit.name}: {hit.source} {hit.cadence}
            </li>
          ))}
          {fight.notes.map((note) => (
            <li key={note} className="break-words">{note}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
