import { GUILD_PHONE_DEFAULT_TAB } from "../src/constants/wowGuild";
import { guildPhoneTab, isUnbuiltGuildLink, withGuildPhoneTab } from "../src/utils/guildPhoneTab";

describe("the guild tab a link opens", () => {
  it.each([
    ["", GUILD_PHONE_DEFAULT_TAB],
    ["tab=firsts", "firsts"],
    ["tab=titles", "titles"],
    ["tab=roster", "roster"],
    // The website's tabs the phone doesn't have yet open the phone's own first tab.
    ["tab=home", GUILD_PHONE_DEFAULT_TAB],
    ["tab=crafting", GUILD_PHONE_DEFAULT_TAB],
    ["tab=help", GUILD_PHONE_DEFAULT_TAB],
    ["tab=week", GUILD_PHONE_DEFAULT_TAB],
    ["tab=nonsense", GUILD_PHONE_DEFAULT_TAB],
    ["recipe=linen", GUILD_PHONE_DEFAULT_TAB],
    ["q=test", "roster"],
    ["class=Mage&tab=titles", "titles"],
  ])("%s opens %s", (query, tab) => {
    expect(guildPhoneTab(new URLSearchParams(query))).toBe(tab);
  });

  it("is picked into the route with everything else kept", () => {
    expect(withGuildPhoneTab(new URLSearchParams("me=test-character&class=Mage"), "firsts").toString()).toBe("me=test-character&class=Mage&tab=firsts");
    expect(withGuildPhoneTab(new URLSearchParams("tab=titles&me=test-character"), "roster").toString()).toBe("tab=roster&me=test-character");
  });
});

describe("a link that names a tab the phone doesn't have", () => {
  it.each([["tab=home"], ["tab=crafting"], ["tab=help"], ["tab=week"], ["tab=arena&me=test-character"], ["recipe=linen"], ["tab=nonsense"]])("%s is not in the app", (query) => {
    expect(isUnbuiltGuildLink(new URLSearchParams(query))).toBe(true);
  });

  it.each([[""], ["me=test-character"], ["tab=roster"], ["tab=firsts&me=test-character"], ["tab=titles"], ["tab=roster&recipe=linen"], ["class=Mage&prof=tailoring"]])("%s is", (query) => {
    expect(isUnbuiltGuildLink(new URLSearchParams(query))).toBe(false);
  });
});
