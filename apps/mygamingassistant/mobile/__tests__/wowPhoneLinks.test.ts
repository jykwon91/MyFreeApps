/// <reference types="node" />
/** No WoW screen links to a page the app doesn't have: links are worked out from the shared paths and asked of wowPhoneHref. */
import fs from "fs";
import path from "path";
import { GUILD_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { wowPhoneHref } from "../src/utils/wowPhoneHref";

describe("where a website path opens in the app", () => {
  it.each([
    "/wow-forever/character",
    "/wow-forever/character/test-character",
    "/wow-forever/classes",
    "/wow-forever/classes/mage",
    "/wow-forever/races?faction=horde",
    "/wow-forever/hunter-pets?family=cat",
    "/wow-forever/server-status?range=7d",
    "/wow-forever/spellbook",
    "/wow-forever/spellbook/mage?q=frost",
    "/wow-forever/macros?class=mage",
    "/wow-forever/downrank?class=priest",
    "/wow-forever/downrank?spell=priest-heal",
    "/wow-forever/auction-house",
    "/wow-forever/auction-house?house=horde&q=linen&quality=epic",
    "/wow-forever/writs",
    "/wow-forever/writs?house=neutral&tier=expert&deals=1&sort=name",
    "/wow-forever/crates",
    "/wow-forever/crates?house=horde&tier=artisan&q=ore&sort=name&dir=desc",
    "/wow-forever/library",
    "/wow-forever/library?ilvl=50&hide=1&q=gnome",
    "/wow-forever/rares",
    "/wow-forever/rares?zone=1429&min=10&max=20&fit=1&confirmed=1",
    "/wow-forever/quests",
    "/wow-forever/quests?zone=1429&side=H&min=10&max=20&new=1&seen=1&q=wolf",
    "/wow-forever/quests/192",
    "/wow-forever/compare",
    "/wow-forever/gear",
    "/wow-forever/gear?view=leveling",
    "/wow-forever/gear?view=preraid",
    "/wow-forever/pre-bis",
    "/wow-forever/goal-planner",
    "/wow-forever/goal-planner?g=tailoring.40.300~cooking.0.300&r=tailoring:3914",
    "/wow-forever/raid-prep",
    "/wow-forever/raid-prep?raid=hyjal_summit",
    "/wow-forever/raid-prep?raid=onyxia",
    "/wow-forever/recipes/farm?r=tailoring%3A18458",
    "/wow-forever/recipes/farm?r=tailoring%3A18458&fit=1",
    "/wow-forever/builds",
    "/wow-forever/builds/drain",
    "/wow-forever/dungeons",
    "/wow-forever/food",
    "/wow-forever/food?lvl=35&class=warrior&act=raid&skill=50",
    "/wow-forever/food/13932",
    "/wow-forever/food/13932?lvl=35&act=leveling",
    "/wow-forever/dungeons/deadmines",
    "/wow-forever/dungeons/deadmines?faction=H",
    "/wow-forever/changes",
    "/wow-forever/changes?cat=spells&class=mage&q=frost",
    "/wow-forever/talents",
    "/wow-forever/talents/mage",
    "/wow-forever/talents/mage?b=2-1&lvl=40&talent=1",
    "/wow-forever/ask",
    "/wow-forever/map?m=1429",
    "/wow-forever/map?to=npc:5482&dir=1",
  ])("%s opens in the app", (href) => {
    expect(wowPhoneHref(href)).toBe(href);
  });

  it.each([GUILD_PAGE_PATH, `${GUILD_PAGE_PATH}?me=test-character`, `${GUILD_PAGE_PATH}?tab=titles`, `${GUILD_PAGE_PATH}?class=Mage&level=60&prof=tailoring&sort=skill`, `${GUILD_PAGE_PATH}?tab=roster&recipe=linen`, `${GUILD_PAGE_PATH}?tab=crafting`, `${GUILD_PAGE_PATH}?tab=help`, `${GUILD_PAGE_PATH}?me=test-character&tab=help`, `${GUILD_PAGE_PATH}?tab=help&help_mode=pvp&help_type=gear`, `${GUILD_PAGE_PATH}?tab=crafting&recipe=linen`, `${GUILD_PAGE_PATH}?recipe=linen`, `${GUILD_PAGE_PATH}?tab=firsts&me=test-character`, `${GUILD_PAGE_PATH}?tab=home&me=test-character&board=honorable-kills`, `${GUILD_PAGE_PATH}?tab=week&me=test-character`, `${GUILD_PAGE_PATH}?tab=arena`])(
    "the guild page, %s, opens in the app",
    (href) => {
      expect(wowPhoneHref(href)).toBe(href);
    },
  );

  it("drops an anchor, which the app's screens don't have", () => {
    expect(wowPhoneHref("/wow-forever/pre-bis#enchants")).toBe("/wow-forever/pre-bis");
    expect(wowPhoneHref("/wow-forever/races/orc#orc-command")).toBe("/wow-forever/races/orc");
  });

  it.each([
    "/wow-forever/map/1429",
    "/wow-forever/classes/",
    "/wow-forever/classes/mage/spells",
    "/wow-forever/server-status/history",
    "/wow-forever/classesx",
    "/wow-forever/hunter-pets/cat",
    "/wow-forever/quests/192/chain",
    "/wow-forever/recipes/farmland",
    "/wow-forever/recipes/farm/extra",
    "/wow-forever/gear?view=mine",
    "/wow-forever/gear?class=mage&view=mine",
    // A shared map view (its marks and route) the phone's map doesn't draw yet.
    "/wow-forever/map?m=1429#view=1~abc",
    "https://example.com/wow-forever/classes",
  ])("%s isn't in the app", (href) => {
    expect(wowPhoneHref(href)).toBeNull();
  });
});

describe("the WoW screens' links", () => {
  const root = path.join(__dirname, "..", "src", "features", "wow");
  const files = (fs.readdirSync(root, { recursive: true }) as string[]).filter((file) => /\.tsx?$/.test(file));

  it("has screens to read", () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it("never spell out a website path: they build it from the shared paths", () => {
    const spelled = files.filter((file) => {
      const code = fs.readFileSync(path.join(root, file), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
      return /["'`]\/wow-forever/.test(code);
    });
    expect(spelled).toEqual([]);
  });
});
