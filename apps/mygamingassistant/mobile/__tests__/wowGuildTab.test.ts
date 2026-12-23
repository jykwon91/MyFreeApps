import { GUILD_PHONE_DEFAULT_TAB } from "../src/constants/wowGuild";
import { guildPhoneTab, isGuildPhoneTabImplied, isUnbuiltGuildLink } from "../src/utils/guildPhoneTab";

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
    // The website's tab the phone doesn't have yet opens the phone's default.
    ["tab=help", GUILD_PHONE_DEFAULT_TAB],
    ["tab=nonsense", GUILD_PHONE_DEFAULT_TAB],
    ["q=test", "roster"],
    ["class=Mage&tab=titles", "titles"],
    ["class=Mage", "roster"],
  ])("%s opens %s", (query, tab) => {
    expect(guildPhoneTab(new URLSearchParams(query))).toBe(tab);
  });
});

describe("a tab a link only implies", () => {
  it.each([["class=Mage"], ["q=test&me=test-character"], ["tab=week"], ["tab=arena&me=test-character"], ["tab=nonsense"], ["tab=help&me=test-character"], ["tab=home"], ["recipe=linen"]])("%s is written into the route", (query) => {
    expect(isGuildPhoneTabImplied(new URLSearchParams(query))).toBe(true);
  });

  it.each([[""], ["me=test-character"], ["board=honorable-kills&faction=1"], ["tab=roster"], ["tab=roster&class=Mage"], ["tab=titles&me=test-character"], ["tab=crafting"], ["tab=crafting&recipe=linen"]])("%s is not", (query) => {
    expect(isGuildPhoneTabImplied(new URLSearchParams(query))).toBe(false);
  });
});

describe("a link that names a tab the phone doesn't have", () => {
  it.each([["tab=help"], ["tab=help&me=test-character"], ["tab=help&recipe=linen"]])("%s is not in the app", (query) => {
    expect(isUnbuiltGuildLink(new URLSearchParams(query))).toBe(true);
  });

  it.each([[""], ["me=test-character"], ["tab=home"], ["tab=week"], ["tab=arena&me=test-character"], ["tab=nonsense"], ["tab=roster"], ["tab=firsts&me=test-character"], ["tab=titles"], ["tab=roster&recipe=linen"], ["class=Mage&prof=tailoring"], ["tab=crafting"], ["tab=crafting&recipe=linen"], ["recipe=linen"]])("%s is", (query) => {
    expect(isUnbuiltGuildLink(new URLSearchParams(query))).toBe(false);
  });
});
