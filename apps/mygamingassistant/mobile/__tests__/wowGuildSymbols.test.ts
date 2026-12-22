import { GUILD_MILESTONES } from "@mygamingassistant/api-client/wow/data/guild/guildMilestones";
import { GUILD_TITLES } from "@mygamingassistant/api-client/wow/data/guild/guildTitles";
import { WOW_SYMBOLS } from "../src/constants/wowSymbols";

describe("the phone's icons for the guild", () => {
  it("has one for every title and milestone, and the race to 60's flag, so no medallion falls back to a question mark", () => {
    const wanted = new Set([...Object.values(GUILD_TITLES).map((title) => title.icon), ...GUILD_MILESTONES.map((milestone) => milestone.icon), "Flag" as const]);
    expect([...wanted].filter((name) => !WOW_SYMBOLS[name])).toEqual([]);
  });
});
