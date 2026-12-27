import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { RAID_NOTE } from "@mygamingassistant/api-client/wow/lib/itemPages/describeItem";
import { questStartText } from "@mygamingassistant/api-client/wow/lib/itemPages/questStartText";
import { directionsHref } from "@mygamingassistant/api-client/wow/food/recipeSources";
import type { InstanceDrop } from "@mygamingassistant/api-client/wow/types/itemPages/instanceDrop";
import type { InstanceInfo } from "@mygamingassistant/api-client/wow/types/itemPages/instanceInfo";
import { INSTANCE_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/instanceKind";
import { INSTANCE_MOB_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/instanceMobKind";
import type { ItemQuest } from "@mygamingassistant/api-client/wow/types/itemPages/itemQuest";
import { ITEM_QUEST_START_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/itemQuestStartKind";
import type { MobSpot, ObjectSpot, QuestGiver } from "@mygamingassistant/api-client/wow/types/recipeSources";
import { FACTION, TERRITORY } from "@mygamingassistant/api-client/wow/types/worldMap";
import { MIN_TOUCH_TARGET } from "@platform/mobile";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import FoodQuestRow from "../src/features/wow/food/FoodQuestRow";
import InstanceDropRow from "../src/features/wow/sources/InstanceDropRow";
import MobRow from "../src/features/wow/sources/MobRow";
import ObjectSpotRow from "../src/features/wow/sources/ObjectSpotRow";
import QuestRow from "../src/features/wow/sources/QuestRow";
import DirectionsLinkSkeleton from "../src/features/wow/shared/DirectionsLinkSkeleton";
import { accessibleAncestors } from "../test-support/accessibleAncestors";
import DirectionsLink from "../src/features/wow/shared/DirectionsLink";
import GatheringZoneRow from "../src/features/wow/gathering/GatheringZoneRow";
import SkinningZoneRow from "../src/features/wow/gathering/SkinningZoneRow";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useNavigation: () => ({ getState: () => ({ index: 0, routes: [{ name: "x" }] }) }),
}));

beforeEach(() => mockPush.mockClear());

const spot = (zoneName: string, zoneId: number, x: number, y: number): MobSpot => ({ zoneId, zoneName, subzone: "", x, y, territory: TERRITORY.alliance });
const giver = (name: string, zoneId: number, x: number, y: number): QuestGiver => ({ kind: "npc", side: null, name, zoneId, zoneName: "Westfall", subzone: "", x, y });
const door: InstanceInfo = { id: 1, name: "Blackrock Depths", kind: INSTANCE_KIND.dungeon, maxLevel: 59, requiredLevel: 52, entrance: spot("Searing Gorge", 51, 35.1, 84.2) };
const quest = (overrides: Partial<ItemQuest>): ItemQuest => ({ id: 7, title: "Test Quest", level: 60, side: "N", givers: [], minLevel: 54, classes: "", hasPage: false, start: null, ...overrides });

/** The wording the website's link has, whatever the page. */
const link = (name: string) => screen.getByRole("link", { name: DIRECTIONS_COPY.directionsTo(name) });

describe("the Directions link says what the website's does", () => {
  it("reads 'Directions to <name>' for a screen reader, shows 'Directions', and opens the route to the spot", async () => {
    await render(<DirectionsLink name="Test Vendor" spot={{ zoneId: 12, x: 40.5, y: 61.2 }} />);
    expect(screen.getByText("Directions")).toBeTruthy();
    await fireEvent.press(link("Test Vendor"));
    expect(mockPush).toHaveBeenCalledWith(directionsHref({ zoneId: 12, x: 40.5, y: 61.2 }));
  });

  it("keeps its own wording, and the name after it, for a link that has one", async () => {
    await render(<DirectionsLink label="Directions on the World Map" name="Test Farm" spot={{ zoneId: 12, x: 40, y: 40 }} />);
    expect(screen.getByRole("link", { name: "Directions on the World Map: Test Farm" })).toBeTruthy();
  });
});

describe("a mob or an object spot", () => {
  it("links to its pack", async () => {
    const mob = { name: "Test Boar", minLevel: 14, maxLevel: 15, chance: 39.2, spot: spot("Westfall", 40, 45.6, 57.4) };
    await render(<MobRow mob={mob} />);
    await fireEvent.press(link("Test Boar"));
    expect(mockPush).toHaveBeenCalledWith(directionsHref(mob.spot));
  });

  it("has no link for a mob with no place", async () => {
    await render(<MobRow mob={{ name: "Test Boar", minLevel: 14, maxLevel: 15, chance: 39.2, spot: null }} />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("links to where most of the objects are, named by its zone", async () => {
    const object: ObjectSpot = { name: "Test Clam", count: 73, spot: spot("Stranglethorn Vale", 33, 26.3, 27.9), gather: null };
    await render(<ObjectSpotRow object={object} />);
    await fireEvent.press(link("Test Clam, Stranglethorn Vale"));
    expect(mockPush).toHaveBeenCalledWith(directionsHref(object.spot));
  });
});

describe("an instance drop", () => {
  const drop: InstanceDrop = { name: "Test Boss", minLevel: 59, maxLevel: 60, chance: 10, kind: INSTANCE_MOB_KIND.boss, instance: door };

  it("links to the dungeon's door, a raid's too", async () => {
    await render(<InstanceDropRow drop={drop} slugs={null} />);
    await fireEvent.press(link("Blackrock Depths entrance"));
    expect(mockPush).toHaveBeenCalledWith(directionsHref(door.entrance!));
  });

  it("has no link when no door is placed", async () => {
    await render(<InstanceDropRow drop={{ ...drop, instance: { ...door, entrance: null } }} slugs={null} />);
    expect(screen.queryByRole("link", { name: /^Directions/ })).toBeNull();
  });
});

describe("a quest that rewards the item", () => {
  it("links to the giver on the player's side", async () => {
    const west = giver("Test Giver", 40, 56.1, 47.5);
    await render(<QuestRow faction={FACTION.alliance} quest={quest({ givers: [west] })} />);
    await fireEvent.press(link("Test Giver"));
    expect(mockPush).toHaveBeenCalledWith(directionsHref(west));
  });

  it("says how it starts when nobody on the map gives it, and links to the mob that drops its item", async () => {
    const start = { kind: ITEM_QUEST_START_KIND.itemDrop, name: "Test Item", via: "Test Mob", instance: null, area: "Westfall", spot: spot("Westfall", 40, 30.5, 70.5) };
    await render(<QuestRow faction={FACTION.alliance} quest={quest({ start })} />);
    expect(screen.getByText(questStartText(start))).toBeTruthy();
    await fireEvent.press(link("Test Mob"));
    expect(mockPush).toHaveBeenCalledWith(directionsHref(start.spot));
  });

  it("links to the raid door for a quest that starts inside a raid, with the raid note", async () => {
    const raid: InstanceInfo = { ...door, name: "Test Raid", kind: INSTANCE_KIND.raid };
    const start = { kind: ITEM_QUEST_START_KIND.inside, name: "Test Giver", via: "", instance: raid, area: "", spot: null };
    await render(<QuestRow faction={FACTION.alliance} quest={quest({ start })} />);
    expect(screen.getByText(RAID_NOTE)).toBeTruthy();
    await fireEvent.press(link("Test Raid"));
    expect(mockPush).toHaveBeenCalledWith(directionsHref(raid.entrance!));
  });

  it("has no link when it starts nowhere that can be placed", async () => {
    const start = { kind: ITEM_QUEST_START_KIND.none, name: "", via: "", instance: null, area: "Westfall", spot: null };
    await render(<QuestRow faction={FACTION.alliance} quest={quest({ start })} />);
    expect(screen.queryByRole("link", { name: /^Directions/ })).toBeNull();
  });

  it("links a food quest to its giver", async () => {
    const west = giver("Test Giver", 40, 56.1, 47.5);
    await render(<FoodQuestRow faction={FACTION.alliance} quest={{ id: 9, title: "Test Stew", level: 11, side: "N", givers: [west] }} />);
    await fireEvent.press(link("Test Giver"));
    expect(mockPush).toHaveBeenCalledWith(directionsHref(west));
  });
});

describe("a zone to gather or skin in", () => {
  it("links a gathering zone to its busiest spot, named by the zone", async () => {
    const zone = {
      zoneId: 40,
      zoneName: "Westfall",
      count: 30,
      totalCount: 30,
      pickableCount: 30,
      skill: 40,
      nodes: [{ id: 2770, name: "Copper Vein", requires: 1, needs: null }],
      spot: spot("Westfall", 40, 60.2, 18.8),
      levels: [10, 20] as const,
      aboveYou: false,
    };
    await render(<GatheringZoneRow zone={zone} />);
    await fireEvent.press(link("Westfall"));
    expect(mockPush).toHaveBeenCalledWith(directionsHref(zone.spot));
    // The zone's words are one spoken group; the link sits outside it, so a screen reader can reach it.
    expect(accessibleAncestors(link("Westfall"))).toBe(0);
    for (const text of screen.getAllByText("Westfall", { exact: false })) expect(accessibleAncestors(text)).toBe(1);
  });

  it("links each beast to its pack", async () => {
    const mobs = [
      { name: "Test Boar", minLevel: 14, maxLevel: 15, spawns: 20, spot: spot("Westfall", 40, 45.6, 57.4), leather: { id: 783, name: "Light Hide" } },
      { name: "Test Wolf", minLevel: 14, maxLevel: 16, spawns: 12, spot: spot("Westfall", 40, 20.1, 33.3), leather: { id: 783, name: "Light Hide" } },
    ];
    await render(<SkinningZoneRow zone={{ zoneId: 40, zoneName: "Westfall", levels: [10, 20], spawns: 32, mobs }} />);
    await fireEvent.press(link("Test Wolf"));
    expect(mockPush).toHaveBeenCalledWith(directionsHref(mobs[1].spot));
    expect(screen.getAllByRole("link", { name: /^Directions to / })).toHaveLength(mobs.length);
  });
});

describe("the Directions link's loading placeholder", () => {
  it("is a full touch target tall, where the link will be", async () => {
    await render(<DirectionsLinkSkeleton testID="placeholder" />);
    const tree = screen.toJSON() as unknown as { children: { props: { style: StyleProp<ViewStyle> } }[] };
    const [bar] = tree.children;
    expect(StyleSheet.flatten(bar?.props.style)?.height).toBe(MIN_TOUCH_TARGET);
  });
});
