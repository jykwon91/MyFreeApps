import { GUILD_RESIST_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import { GUILD_RESIST_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildResistPhoneCopy";
import { HELP_VIEW_RESIST } from "@mygamingassistant/api-client/wow/lib/guild/resistParams";

/** The Help tab's views, in the order the chips show them. */
export const GUILD_HELP_VIEWS = [
  { value: "upgrades", label: GUILD_RESIST_PHONE_COPY.upgrades },
  { value: HELP_VIEW_RESIST, label: GUILD_RESIST_TEXT.heading },
] as const;
