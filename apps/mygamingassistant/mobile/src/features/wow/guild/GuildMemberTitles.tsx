import { GUILD_TITLE_COPY, GUILD_TITLE_SHOWN } from "@mygamingassistant/api-client/wow/data/guild/guildTitles";
import type { GuildTitle } from "@mygamingassistant/api-client/wow/types/guild/guildTitle";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { GUILD_MESSAGES, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import GuildTitleBadge from "./GuildTitleBadge";

interface GuildMemberTitlesProps {
  /** The member's titles, rarest first; undefined or empty for none. */
  titles: readonly GuildTitle[] | undefined;
}

/** A member's guild titles by their name: the rarest few, and "+N" to show the rest. */
export default function GuildMemberTitles({ titles }: GuildMemberTitlesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  if (!titles || titles.length === 0) return null;
  const more = titles.slice(GUILD_TITLE_SHOWN);
  const shown = isOpen ? titles : titles.slice(0, GUILD_TITLE_SHOWN);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }} testID={GUILD_TEST_IDS.memberTitles}>
      {shown.map((title) => (
        <GuildTitleBadge key={title.boardId} title={title} />
      ))}
      {more.length > 0 ? (
        <Pressable
          accessibilityLabel={isOpen ? GUILD_TITLE_COPY.showFewer : GUILD_TITLE_COPY.showMore(more.length)}
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          onPress={() => setIsOpen(!isOpen)}
          style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.primary }}>{isOpen ? GUILD_MESSAGES.less : GUILD_MESSAGES.more(more.length)}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
