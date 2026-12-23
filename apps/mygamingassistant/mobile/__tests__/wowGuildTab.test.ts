import { GUILD_TABS } from "@mygamingassistant/api-client/wow/data/guild/guildTabs";
import { GUILD_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_PHONE_DEFAULT_TAB, GUILD_PHONE_TABS } from "../src/constants/wowGuild";
import { isUnbuiltWowHref } from "../src/utils/isUnbuiltWowHref";
import { guildPhoneTab, isGuildPhoneTabImplied } from "../src/utils/guildPhoneTab";

describe("the guild tab a link opens", () => {
  it.each([
    ["", GUILD_PHONE_DEFAULT_TAB],
    ["tab=firsts", "firsts"],
    ["tab=titles", "titles"],
    ["tab=roster", "roster"],
    ["tab=home", "home"],
    ["me=test-character", "home"],
    ["board=honorable-kills&faction=1", "home"],
    // The retired tabs open Home, as on the website.
    ["tab=week", "home"],
    ["tab=arena&me=test-character", "home"],
    ["tab=crafting", "crafting"],
    ["tab=crafting&recipe=linen", "crafting"],
    // A recipe search names its tab, as on the website, unless a tab is named.
    ["recipe=linen", "crafting"],
    ["recipe=linen&class=Mage", "crafting"],
    ["tab=titles&recipe=linen", "titles"],
    ["tab=help", "help"],
    ["tab=help&help_by=test-character-1", "help"],
    ["tab=help&me=test-character", "help"],
    // A tab nobody has opens the default, as on the website.
    ["tab=nonsense", GUILD_PHONE_DEFAULT_TAB],
    ["tab=Help", GUILD_PHONE_DEFAULT_TAB],
    ["q=test", "roster"],
    ["class=Mage&tab=titles", "titles"],
    ["class=Mage", "roster"],
  ])("%s opens %s", (query, tab) => {
    expect(guildPhoneTab(new URLSearchParams(query))).toBe(tab);
  });
});

describe("a tab a link only implies", () => {
  it.each([["class=Mage"], ["q=test&me=test-character"], ["tab=week"], ["tab=arena&me=test-character"], ["tab=nonsense"], ["tab=home"], ["recipe=linen"]])("%s is written into the route", (query) => {
    expect(isGuildPhoneTabImplied(new URLSearchParams(query))).toBe(true);
  });

  it.each([[""], ["me=test-character"], ["board=honorable-kills&faction=1"], ["tab=roster"], ["tab=roster&class=Mage"], ["tab=titles&me=test-character"], ["tab=crafting"], ["tab=crafting&recipe=linen"], ["tab=help"], ["tab=help&me=test-character"], ["tab=help&help_type=gear&help_l60=1"]])("%s is not", (query) => {
    expect(isGuildPhoneTabImplied(new URLSearchParams(query))).toBe(false);
  });
});

describe("the phone's tabs", () => {
  it("are the website's six, in its order, with no tab left out", () => {
    expect(GUILD_PHONE_TABS).toEqual(GUILD_TABS);
    expect(GUILD_PHONE_TABS).toEqual(["home", "firsts", "titles", "crafting", "roster", "help"]);
  });

  it.each([["tab=help"], ["tab=help&me=test-character"], ["tab=help&recipe=linen"], ["tab=help&help_mode=pvp"]])("%s is a link into the app, never plain text", (query) => {
    expect(isUnbuiltWowHref(GUILD_PAGE_PATH, query, "")).toBe(false);
  });
});
