import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { VENDORS_FIRST, VENDORS_MAX } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageConfig";
import { INSTANCE_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/instanceKind";
import { INSTANCE_MOB_KIND } from "@mygamingassistant/api-client/wow/types/itemPages/instanceMobKind";
import type { InstanceDrop } from "@mygamingassistant/api-client/wow/types/itemPages/instanceDrop";
import { directionsHref } from "@mygamingassistant/api-client/wow/food/recipeSources";
import { MOB_KIND, type DropMob, type VendorSpot } from "@mygamingassistant/api-client/wow/types/recipeSources";
import { FACTION, TERRITORY } from "@mygamingassistant/api-client/wow/types/worldMap";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SOURCE_ROWS_SHOWN } from "../src/constants/wowItems";
import InstanceDropList from "../src/features/wow/sources/InstanceDropList";
import MobList from "../src/features/wow/sources/MobList";
import VendorList from "../src/features/wow/sources/VendorList";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  useRouter: () => ({ push: mockPush, back: jest.fn() }),
  useNavigation: () => ({ getState: () => ({ index: 0, routes: [{ name: "x" }] }) }),
}));

const vendor = (index: number, faction: VendorSpot["faction"], overrides: Partial<VendorSpot> = {}): VendorSpot => ({
  npcId: index,
  name: `Vendor ${index}`,
  title: "",
  zoneId: 1519,
  zoneName: "Stormwind City",
  subzone: "",
  x: 50,
  y: 50,
  faction,
  limited: false,
  stock: 0,
  restockMinutes: 0,
  ...overrides,
});

const mob = (index: number, overrides: Partial<DropMob> = {}): DropMob => ({
  name: `Mob ${index}`,
  minLevel: 10,
  maxLevel: 12,
  chance: 5,
  spot: { zoneId: 12, zoneName: "Elwynn Forest", subzone: "", x: 40, y: 40, territory: TERRITORY.alliance },
  kind: MOB_KIND.farm,
  ...overrides,
});

const instanceDrop = (index: number): InstanceDrop => ({
  name: `Boss ${index}`,
  minLevel: 59,
  maxLevel: 60,
  chance: 10,
  kind: INSTANCE_MOB_KIND.boss,
  instance: { id: 1, name: "Blackrock Depths", kind: INSTANCE_KIND.dungeon, maxLevel: 59, requiredLevel: 52, entrance: null },
});

const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
beforeEach(() => {
  announce.mockClear();
  mockPush.mockClear();
});

describe("the vendors of an item", () => {
  const vendors = [
    ...Array.from({ length: 40 }, (_, index) => vendor(index, FACTION.alliance)),
    ...Array.from({ length: 4 }, (_, index) => vendor(100 + index, FACTION.horde)),
  ];

  it("gives each vendor a Directions link that opens the map's route to where they stand", async () => {
    await render(<VendorList faction={FACTION.alliance} vendors={[vendor(1, FACTION.alliance, { zoneId: 1519, x: 77.5, y: 52.7 })]} zoneId={null} />);
    await fireEvent.press(screen.getByRole("link", { name: DIRECTIONS_COPY.directionsTo("Vendor 1") }));
    expect(mockPush).toHaveBeenCalledWith(directionsHref({ zoneId: 1519, x: 77.5, y: 52.7 }));
  });

  it("lists the first three, then up to thirty, and says how many are not listed", async () => {
    await render(<VendorList faction={FACTION.alliance} vendors={vendors} zoneId={null} />);
    expect(screen.getAllByText(/^Vendor \d+$/)).toHaveLength(VENDORS_FIRST);
    await fireEvent.press(screen.getByRole("button", { name: `Show ${VENDORS_MAX - VENDORS_FIRST} more` }));
    expect(screen.getAllByText(/^Vendor \d+$/)).toHaveLength(VENDORS_MAX);
    expect(screen.getByText("…and 10 more across the world.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Show \d+ more$/ })).toBeNull();
  });

  it("keeps the other faction's vendors behind a button, with the words that you can't buy from them", async () => {
    await render(<VendorList faction={FACTION.alliance} vendors={vendors} zoneId={null} />);
    expect(screen.queryByText("Vendor 100")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Show 4 Horde vendors" }));
    expect(screen.getByRole("header", { name: /^Horde vendors/ })).toBeTruthy();
    expect(screen.getByText("— you can't buy from these")).toBeTruthy();
    expect(screen.getAllByText(/^Vendor 10\d$/)).toHaveLength(4);
  });

  it("says aloud what a pressed Show button added, since the button goes", async () => {
    await render(<VendorList faction={FACTION.alliance} vendors={vendors} zoneId={null} />);
    await fireEvent.press(screen.getByRole("button", { name: `Show ${VENDORS_MAX - VENDORS_FIRST} more` }));
    expect(announce).toHaveBeenLastCalledWith(`Showing all ${VENDORS_MAX} vendors`, { queue: true });
    await fireEvent.press(screen.getByRole("button", { name: "Show 4 Horde vendors" }));
    expect(announce).toHaveBeenLastCalledWith("Showing all 4 Horde vendors", { queue: true });
  });

  it("says when only the other faction sells it", async () => {
    await render(<VendorList faction={FACTION.alliance} vendors={[vendor(1, FACTION.horde)]} zoneId={null} />);
    expect(screen.getByText("Only Horde vendors sell it.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Show 1 Horde vendor" })).toBeTruthy();
  });

  it("names a limited stock in words", async () => {
    await render(<VendorList faction={FACTION.alliance} vendors={[vendor(1, FACTION.alliance, { limited: true, stock: 2, restockMinutes: 60 })]} zoneId={null} />);
    expect(screen.getByText(/^Limited: /)).toBeTruthy();
  });
});

describe("the mobs that drop an item", () => {
  const ranked = Array.from({ length: 12 }, (_, index) => ({ mob: mob(index), tooHigh: false }));

  it("lists five, then all of them behind Show all", async () => {
    await render(<MobList faction={FACTION.alliance} level={null} mobs={ranked} />);
    expect(screen.getAllByText(/^Mob \d+ \(/)).toHaveLength(SOURCE_ROWS_SHOWN);
    await fireEvent.press(screen.getByRole("button", { name: "Show all 12" }));
    expect(screen.getAllByText(/^Mob \d+ \(/)).toHaveLength(12);
  });

  it("offers nothing to open when there are five or fewer", async () => {
    await render(<MobList faction={FACTION.alliance} level={null} mobs={ranked.slice(0, SOURCE_ROWS_SHOWN)} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says in words, not only in a colour, that a spot is on the other faction's ground", async () => {
    const hostile = mob(1, { spot: { zoneId: 17, zoneName: "The Barrens", subzone: "", x: 50, y: 50, territory: TERRITORY.horde } });
    await render(<MobList faction={FACTION.alliance} level={null} mobs={[{ mob: hostile, tooHigh: false }]} />);
    expect(screen.getByText(/Horde territory/)).toBeTruthy();
  });

  it("says why a mob is no farm target, and when it is too high for the player", async () => {
    await render(
      <MobList
        faction={FACTION.alliance}
        level={10}
        mobs={[
          { mob: mob(1, { kind: MOB_KIND.rare }), tooHigh: false },
          { mob: mob(2, { maxLevel: 40 }), tooHigh: true },
        ]}
      />,
    );
    expect(screen.getByText(/Rare spawn/)).toBeTruthy();
    expect(screen.getByText(/Too high for level 10/)).toBeTruthy();
  });
});

describe("the dungeon mobs that drop an item", () => {
  it("lists five, then all of them behind Show all, then says how many more are inside", async () => {
    const drops = Array.from({ length: 8 }, (_, index) => instanceDrop(index));
    await render(<InstanceDropList drops={drops} more={3} note="" />);
    expect(screen.getAllByText(/^Boss \d+ · boss/)).toHaveLength(SOURCE_ROWS_SHOWN);
    expect(screen.getByText("And 3 more mobs inside.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Show all 8" }));
    expect(screen.getAllByText(/^Boss \d+ · boss/)).toHaveLength(8);
  });
});
