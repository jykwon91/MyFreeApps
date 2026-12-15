import GuildMemberLink from "@/games/wow-forever/components/guild/GuildMemberLink";
import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { GUILD_HELP_SELF_MADE } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { guideProfession } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { professionIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIcons";
import type { GuildMatchCrafter } from "@mygamingassistant/api-client/wow/types/guild/guildMatch";

interface GuildMatchCrafterLineProps {
  crafter: GuildMatchCrafter;
  /** The member being helped makes it themselves. */
  selfMade: boolean;
}

/** Who in the guild makes it, with their skill. */
export default function GuildMatchCrafterLine({ crafter, selfMade }: GuildMatchCrafterLineProps) {
  const guide = guideProfession(crafter.profession_id);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {selfMade ? (
        <span data-testid="guild-match-self">{GUILD_HELP_SELF_MADE}</span>
      ) : (
        <GuildMemberLink member={crafter} size="sm" />
      )}
      <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
        {guide && <GameIcon icon={professionIcon(guide)} size={16} alt="" />}
        {crafter.profession_name} {crafter.skill}/{crafter.max_skill}
      </span>
    </div>
  );
}
