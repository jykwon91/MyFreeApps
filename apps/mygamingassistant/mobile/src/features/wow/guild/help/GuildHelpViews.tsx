import { GUILD_RESIST_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import { GUILD_RESIST_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildResistPhoneCopy";
import { HELP_VIEW_RESIST } from "@mygamingassistant/api-client/wow/lib/guild/resistParams";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import GuildHelpChipGroup from "./GuildHelpChipGroup";

const VIEWS = [
  { value: "upgrades", label: GUILD_RESIST_PHONE_COPY.upgrades },
  { value: HELP_VIEW_RESIST, label: GUILD_RESIST_TEXT.heading },
] as const;

interface GuildHelpViewsProps {
  isResist: boolean;
  onPick: (isResist: boolean) => void;
}

/** The Help tab's two views: the usual upgrades, and the resistance fights (kept apart because upgrades leave resistance out). */
export default function GuildHelpViews({ isResist, onPick }: GuildHelpViewsProps) {
  return (
    <GuildHelpChipGroup
      chipLabel={GUILD_RESIST_PHONE_COPY.viewAccessibility}
      groupLabel={GUILD_RESIST_PHONE_COPY.viewLabel}
      onPick={(view) => onPick(view === HELP_VIEW_RESIST)}
      options={VIEWS}
      testID={GUILD_TEST_IDS.helpViews}
      value={isResist ? HELP_VIEW_RESIST : "upgrades"}
    />
  );
}
