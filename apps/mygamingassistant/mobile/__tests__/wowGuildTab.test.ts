import { GUILD_PHONE_DEFAULT_TAB } from "../src/constants/wowGuild";
import { guildPhoneTab, isGuildPhoneTabImplied, isUnbuiltGuildLink, withGuildPhoneTab } from "../src/utils/guildPhoneTab";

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
    // The website's tabs the phone doesn't have yet open the phone's default.
    ["tab=crafting", GUILD_PHONE_DEFAULT_TAB],
    ["tab=help", GUILD_PHONE_DEFAULT_TAB],
    ["tab=nonsense", GUILD_PHONE_DEFAULT_TAB],
    ["recipe=linen", GUILD_PHONE_DEFAULT_TAB],
    ["q=test", "roster"],
    ["class=Mage&tab=titles", "titles"],
    ["class=Mage", "roster"],
  ])("%s opens %s", (query, tab) => {
    expect(guildPhoneTab(new URLSearchParams(query))).toBe(tab);
  });

  it("is picked into the route with everything else kept", () => {
    expect(withGuildPhoneTab(new URLSearchParams("me=test-character&class=Mage"), "firsts").toString()).toBe("me=test-character&class=Mage&tab=firsts");
    expect(withGuildPhoneTab(new URLSearchParams("tab=titles&me=test-character"), "roster").toString()).toBe("tab=roster&me=test-character");
  });
});

describe("a tab a link only implies", () => {
  it.each([["class=Mage"], ["q=test&me=test-character"], ["tab=week"], ["tab=arena&me=test-character"], ["tab=crafting"], ["tab=nonsense"], ["tab=help&me=test-character"]])("%s is written into the route", (query) => {
    expect(isGuildPhoneTabImplied(new URLSearchParams(query))).toBe(true);
  });

  it.each([[""], ["me=test-character"], ["recipe=linen"], ["board=honorable-kills&faction=1"], ["tab=home"], ["tab=roster"], ["tab=roster&class=Mage"], ["tab=titles&me=test-character"]])("%s is not", (query) => {
    expect(isGuildPhoneTabImplied(new URLSearchParams(query))).toBe(false);
  });
});

describe("a link that names a tab the phone doesn't have", () => {
  it.each([["tab=crafting"], ["tab=help"], ["recipe=linen"], ["tab=help&me=test-character"]])("%s is not in the app", (query) => {
    expect(isUnbuiltGuildLink(new URLSearchParams(query))).toBe(true);
  });

  it.each([[""], ["me=test-character"], ["tab=home"], ["tab=week"], ["tab=arena&me=test-character"], ["tab=nonsense"], ["tab=roster"], ["tab=firsts&me=test-character"], ["tab=titles"], ["tab=roster&recipe=linen"], ["class=Mage&prof=tailoring"]])("%s is", (query) => {
    expect(isUnbuiltGuildLink(new URLSearchParams(query))).toBe(false);
  });
});
