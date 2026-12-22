import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import { GUILD_PAGE_PATH, GUILD_SLUG } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { LEADERBOARD_PARAMS } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { Chip, ChipButton } from "@platform/mobile";
import { View } from "react-native";
import { CHARACTER_MESSAGES } from "../../../constants/wowCharacter";
import WowLink from "../shared/WowLink";

interface CharacterGuildChipProps {
  character: CharacterResponse;
  /** The guild's name. */
  guild: string;
  /** The guild's tag, in the game's angle brackets. */
  tag: string;
}

/** The character's guild: the site's one guild opens its page (with this character picked out); any other stays text. */
export default function CharacterGuildChip({ character, guild, tag }: CharacterGuildChipProps) {
  // The game's angle brackets would be read out as "less than".
  const plain = (
    <View accessibilityLabel={CHARACTER_MESSAGES.guild(guild)} accessible>
      <Chip label={tag} />
    </View>
  );
  if (character.guild_slug !== GUILD_SLUG) return plain;
  const href = `${GUILD_PAGE_PATH}?${LEADERBOARD_PARAMS.me}=${encodeURIComponent(character.slug)}`;
  return (
    <WowLink fallback={plain} href={href}>
      {(open) => <ChipButton accessibilityLabel={CHARACTER_COPY.guildLink(guild)} label={tag} onPress={open} />}
    </WowLink>
  );
}
