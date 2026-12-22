import { Link } from "react-router-dom";
import UseCharacterReset from "@/games/wow-forever/components/character/UseCharacterReset";
import CharacterKeepControls from "@/games/wow-forever/components/character/CharacterKeepControls";
import { Button } from "@platform/ui";
import { Check } from "lucide-react";
import { characterBadges } from "@mygamingassistant/api-client/wow/lib/character/characterBadges";
import { characterFullName } from "@mygamingassistant/api-client/wow/lib/character/characterFullName";
import { characterGuildTag } from "@mygamingassistant/api-client/wow/lib/character/characterGuildTag";
import { knownItemLevel } from "@mygamingassistant/api-client/wow/lib/character/knownItemLevel";
import { GUILD_PAGE_PATH, GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { LEADERBOARD_PARAMS } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { BADGE } from "@mygamingassistant/api-client/wow/data/badgeStyles";
import { useCharacterKeeping } from "@mygamingassistant/api-client/wow/hooks/useCharacterKeeping";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { selectCharacter } from "@mygamingassistant/api-client/wow/lib/character/selectCharacter";
import { playerSettingsFromCharacter } from "@mygamingassistant/api-client/wow/lib/character/characterPlayerSettings";
import { relativeTime } from "@mygamingassistant/api-client/wow/lib/serverStatusTime";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

/** Who the character is, when Blizzard last saw them, and a way to set MGA's pages to them. */
export default function CharacterHeader({ character }: { character: CharacterResponse }) {
  const [, updateSettings] = usePlayerSettings();
  const { use } = useCharacterKeeping(character.slug);
  const wanted = playerSettingsFromCharacter(character);
  const guild = characterGuildTag(character.guild);
  const itemLevel = knownItemLevel(character.equipped_item_level);
  // topdeadcenter (the site's one guild page) is a link there; any other guild stays plain text.
  const guildLinked = guild !== null && character.guild_slug === GUILD_SLUG;
  const badges = [...characterBadges(character), ...(guild && !guildLinked ? [guild] : [])];
  return (
    <section className="space-y-2" aria-label="Character">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">
          {characterFullName(character)}
        </h2>
        {wanted && use === "unused" ? (
          <Button variant="secondary" size="sm" onClick={() => selectCharacter(wanted, updateSettings)} className="min-h-[36px]">
            {CHARACTER_COPY.useForPages}
          </Button>
        ) : null}
        {wanted && use === "used" ? (
          <Button variant="secondary" size="sm" disabled className="min-h-[36px]">
            <Check className="mr-1 h-4 w-4" aria-hidden /> {CHARACTER_COPY.usedByPages}
          </Button>
        ) : null}
        {wanted && use === "changed" ? (
          <UseCharacterReset
            state={{ characterName: characterFullName(character), overridden: true, reset: () => selectCharacter(wanted, updateSettings) }}
          />
        ) : null}
      </div>
      <p className="text-sm">
        {CHARACTER_COPY.levelLine(character.level, character.race, character.class_name)}
        {itemLevel === null ? null : <span className="text-muted-foreground"> · {CHARACTER_COPY.itemLevel(itemLevel)}</span>}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {badges.map((badge) => (
          <span key={badge} className={BADGE}>
            {badge}
          </span>
        ))}
        {guildLinked ? (
          <Link
            to={`${GUILD_PAGE_PATH}?${LEADERBOARD_PARAMS.me}=${encodeURIComponent(character.slug)}`}
            className="inline-flex min-h-[44px] items-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={CHARACTER_COPY.guildLink(character.guild ?? "")}
          >
            <span className={`${BADGE} hover:bg-muted/40 underline-offset-2 hover:underline`}>{guild}</span>
          </Link>
        ) : null}
        {character.last_login ? (
          <span className="text-xs text-muted-foreground">{CHARACTER_COPY.lastLogOut(relativeTime(character.last_login))}</span>
        ) : null}
      </div>
      {wanted ? (
        <p className="text-xs text-muted-foreground">{CHARACTER_COPY.useNote}</p>
      ) : null}
      <CharacterKeepControls slug={character.slug} name={characterFullName(character)} />
    </section>
  );
}
