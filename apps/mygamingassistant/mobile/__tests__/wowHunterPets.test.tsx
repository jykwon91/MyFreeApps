import { hunterPetsNoteParagraphs } from "@mygamingassistant/api-client/wow/data/hunterPets/hunterPetsCopy";
import { areTeachersUnknown } from "@mygamingassistant/api-client/wow/lib/hunterPets/areTeachersUnknown";
import { filterBeasts } from "@mygamingassistant/api-client/wow/lib/hunterPets/filterBeasts";
import { loadHunterPets } from "@mygamingassistant/api-client/wow/lib/hunterPets/loadHunterPets";
import { teachersBySpell } from "@mygamingassistant/api-client/wow/lib/hunterPets/teachersBySpell";
import type { BeastFilters } from "@mygamingassistant/api-client/wow/types/hunterPets/beastFilters";
import type { HunterPetsData } from "@mygamingassistant/api-client/wow/types/hunterPets/hunterPetsData";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { BEAST_COUNT_ANNOUNCE_DELAY_MS } from "../src/constants/wowHunterPets";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { scrollIntoView } from "../src/utils/scrollIntoView";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("../src/utils/scrollIntoView", () => ({ scrollIntoView: jest.fn() }));
// The real loader, which a test can make fail for one call.
jest.mock("@mygamingassistant/api-client/wow/lib/hunterPets/loadHunterPets", () => ({
  loadHunterPets: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/lib/hunterPets/loadHunterPets").loadHunterPets),
}));

const PAGE = "/wow-forever/hunter-pets";
const CAT_OWN_LINE = "Not every family learns: Bite, Claw, Dash, Prowl";
const HIDDEN = { includeHiddenElements: true };
const load = jest.mocked(loadHunterPets);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
let data: HunterPetsData;

/** "12 of 700 beasts", from the data the app carries. */
function countFor(patch: Partial<BeastFilters>): string {
  const shown = filterBeasts(data.beasts, data.families, { family: null, query: "", sort: "level", ...patch });
  return `${shown.length} of ${data.beasts.length} beasts`;
}

const family = (slug: string) => data.families.find((each) => each.slug === slug)!;

beforeAll(async () => {
  data = await loadHunterPets();
});
beforeEach(() => {
  announce.mockClear();
  jest.mocked(scrollIntoView).mockClear();
});

describe("the pet families", () => {
  it("lists each with its modifiers, food and own abilities, and says where it comes from", async () => {
    await renderApp(PAGE);
    expect(await screen.findByRole("button", { name: /^Cat, Damage \+\d+% · Armor .*, Eats .*, Not every family learns: .*Prowl/ })).toBeTruthy();
    expect(screen.getByText(CAT_OWN_LINE)).toBeTruthy();
    expect(screen.getByRole("header", { name: "Pet families" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Families", selected: true })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Fox, New in Forever, / })).toBeTruthy();
    expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Where this guide comes from" }));
    const seen = data.beasts.filter((beast) => beast.seenOn !== null).length;
    expect(await screen.findByText(new RegExp(`\\(${seen} so far\\)`))).toBeTruthy();
    expect(hunterPetsNoteParagraphs(seen)).toHaveLength(2);
  });

  it("opens a family's abilities without adding to Back, and shows it picked", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Hunter pets, / }));
    await fireEvent.press(await screen.findByRole("button", { name: /^Cat, / }));
    expect(screen).toHaveSearchParams({ family: "cat", view: "abilities" });
    expect(screen.getByRole("header", { name: "Cat abilities" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Families" }));
    expect(screen.getByRole("button", { name: /^Cat, /, selected: true })).toBeTruthy();
    expect(screen.getByText("Picked")).toBeTruthy();
    await act(async () => router.back());
    expect(screen.queryByTestId("wow-hunter-pets")).toBeNull();
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});

describe("changing lists", () => {
  it("tells a screen reader what is there now, after a family or a tab is picked", async () => {
    await renderApp(PAGE);
    await screen.findByRole("button", { name: /^Cat, / });
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: /^Cat, / }));
    expect(announce).toHaveBeenLastCalledWith("Cat abilities", { queue: true });
    await fireEvent.press(screen.getByRole("tab", { name: "Beasts" }));
    expect(announce).toHaveBeenLastCalledWith("Tamable beasts", { queue: true });
    await fireEvent.press(screen.getByRole("tab", { name: "Families" }));
    expect(announce).toHaveBeenLastCalledWith("Pet families", { queue: true });
  });
});

describe("the pet abilities", () => {
  it("stay folded until opened, then name who learns them", async () => {
    await renderApp(`${PAGE}?view=abilities`);
    const bite = data.abilities.find((ability) => ability.slug === "bite")!;
    expect(await screen.findByRole("button", { name: `Bite, ${bite.ranks.length} ranks` })).toBeTruthy();
    expect(screen.queryByText(/^Rank 1 · pet level/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: `Bite, ${bite.ranks.length} ranks` }));
    expect(screen.getByRole("header", { name: `Rank 1 · pet level ${bite.ranks[0].level}` })).toBeTruthy();
    expect(screen.getByText(/^Learned by: .*Cat/)).toBeTruthy();
  });

  it("says when every family learns one", async () => {
    const everyone = data.abilities.find((ability) => ability.familyIds.length === data.families.length)!;
    await renderApp(`${PAGE}?view=abilities`);
    await fireEvent.press(await screen.findByRole("button", { name: new RegExp(`^${everyone.name}, `) }));
    expect(screen.getByText("Learned by every family")).toBeTruthy();
  });

  it("lists a rank's first five teachers, then all, and brings the rank back into view when closed", async () => {
    const teachers = teachersBySpell(data.beasts);
    const ability = data.abilities.find((each) => (teachers.get(each.ranks[0].spell)?.length ?? 0) > 5)!;
    const all = teachers.get(ability.ranks[0].spell)!;
    // A name that shows nowhere else while the ability is open and its lists are short.
    const alwaysShown = ability.ranks.flatMap((rank) => (teachers.get(rank.spell) ?? []).slice(0, 5).map((beast) => beast.name));
    const sixth = all.slice(5).find((beast) => alwaysShown.every((name) => !name.includes(beast.name)))!;
    await renderApp(`${PAGE}?view=abilities`);
    await fireEvent.press(await screen.findByRole("button", { name: new RegExp(`^${ability.name}, `) }));
    expect(screen.queryByText(sixth.name, { exact: false })).toBeNull();
    await fireEvent.press(screen.getAllByRole("button", { name: `Show all ${all.length}` })[0]);
    expect(screen.getAllByText(sixth.name, { exact: false }).length).toBeGreaterThan(0);
    expect(scrollIntoView).not.toHaveBeenCalled();
    await fireEvent.press(screen.getAllByRole("button", { name: "Show fewer" })[0]);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("tells a rank no beast teaches from one that isn't known", async () => {
    const teachers = teachersBySpell(data.beasts);
    const unknown = data.abilities.find((ability) =>
      ability.ranks.some((rank) => areTeachersUnknown(ability, rank, teachers.get(rank.spell) ?? [])),
    )!;
    const none = data.abilities.find((ability) =>
      ability.ranks.some((rank) => !teachers.get(rank.spell) && !areTeachersUnknown(ability, rank, [])),
    )!;
    await renderApp(`${PAGE}?view=abilities`);
    await fireEvent.press(await screen.findByRole("button", { name: new RegExp(`^${unknown.name}, `) }));
    expect(screen.getAllByText("Which beasts teach this isn't known yet.").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Unconfirmed: what this means" }).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${unknown.name}, `) }));
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${none.name}, `) }));
    expect(screen.getAllByText("No tamable Classic beast teaches this rank.").length).toBeGreaterThan(0);
  });

  it("keeps showing abilities when a linked family is cleared", async () => {
    await renderApp(`${PAGE}?family=cat`);
    await fireEvent.press(await screen.findByRole("button", { name: "Family, Cat" }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Every family" }));
    expect(screen).toHaveSearchParams({ view: "abilities" });
    expect(screen.getByRole("header", { name: "Pet abilities" })).toBeTruthy();
  });
});

describe("the tamable beasts", () => {
  it("starts from a linked search, which typing then leaves out of the address", async () => {
    await renderApp(`${PAGE}?q=durotar`);
    expect(await screen.findByText(countFor({ query: "durotar" }))).toBeTruthy();
    expect(screen.getByDisplayValue("durotar")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Search"), "mulgore");
    expect(screen.getByText(countFor({ query: "mulgore" }))).toBeTruthy();
    expect(screen).toHaveSearchParams({ q: "durotar" });
  });

  it("keeps what was typed while another list is looked at", async () => {
    await renderApp(`${PAGE}?view=beasts`);
    await fireEvent.changeText(await screen.findByLabelText("Search"), "mulgore");
    await fireEvent.press(screen.getByRole("tab", { name: "Families" }));
    await fireEvent.press(screen.getByRole("tab", { name: "Beasts" }));
    expect(screen.getByDisplayValue("mulgore")).toBeTruthy();
  });

  it("takes a new search from a link that arrives while it is open", async () => {
    await renderApp(`${PAGE}?q=durotar`);
    await fireEvent.changeText(await screen.findByLabelText("Search"), "teldrassil");
    await act(async () => router.setParams({ q: "mulgore" }));
    expect(screen.getByDisplayValue("mulgore")).toBeTruthy();
    expect(screen.getByText(countFor({ query: "mulgore" }))).toBeTruthy();
  });

  it("reads out the new count only once the typing stops", async () => {
    await renderApp(`${PAGE}?view=beasts`);
    const search = await screen.findByLabelText("Search");
    await fireEvent.changeText(search, "d");
    await fireEvent.changeText(search, "durotar");
    expect(announce).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTimeAsync(BEAST_COUNT_ANNOUNCE_DELAY_MS));
    expect(announce.mock.calls).toEqual([[countFor({ query: "durotar" }), { queue: true }]]);
  });

  it("narrows by family, which its rows then leave out, and sorts, from the Filters sheet", async () => {
    await renderApp(`${PAGE}?view=beasts`);
    expect(await screen.findByRole("header", { name: "Tamable beasts" })).toBeTruthy();
    expect((await screen.findAllByText(/^[A-Z][\w ]+ · level \d/)).length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole("button", { name: "Filters" }));
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Family: Cat" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Sort by: Zone, A to Z" }));
    await fireEvent.press(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByText(countFor({ family: family("cat").slug }))).toBeTruthy();
    expect(screen.queryAllByText(/^Cat · level/)).toHaveLength(0);
    expect(screen.getAllByText(/^level \d/).length).toBeGreaterThan(0);
    expect(screen).toHaveSearchParams({ view: "beasts", family: "cat", sort: "zone" });
    expect(screen.getByRole("button", { name: "Filters (2)" })).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Zone, A to Z" }));
    await fireEvent.press(screen.getByRole("button", { name: "Remove filter: Cat" }));
    expect(screen).toHaveSearchParams({ view: "beasts" });
    expect(screen.getByText(countFor({}))).toBeTruthy();
  });

  it("names what a beast teaches", async () => {
    const [first] = filterBeasts(data.beasts, data.families, { family: "cat", query: "", sort: "level" }).filter((beast) => beast.teaches.length);
    await renderApp(`${PAGE}?view=beasts&q=${encodeURIComponent(first.name)}`);
    const teaching = first.teaches[0];
    expect((await screen.findAllByText(`${teaching.abilityName} (rank ${teaching.rank})`)).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Teaches:").length).toBeGreaterThan(0);
  });

  it("offers to clear the search and family when nothing matches", async () => {
    await renderApp(`${PAGE}?q=zzzz&family=cat`);
    expect(await screen.findByText("No tamable beasts match these filters.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Clear search and family" }));
    expect(screen.getByText(countFor({}))).toBeTruthy();
    expect(screen).toHaveSearchParams({ view: "beasts" });
    expect(screen.queryByDisplayValue("zzzz")).toBeNull();
  });

  it("names only what is set on the way out of an empty list", async () => {
    await renderApp(`${PAGE}?q=zzzz`);
    // By its words: the field's own cross reads the same, and does the same.
    await fireEvent.press(await screen.findByText("Clear search"));
    expect(screen.getByText(countFor({}))).toBeTruthy();
  });

  it("says where they come from above the list", async () => {
    await renderApp(`${PAGE}?view=beasts`);
    expect(await screen.findByRole("button", { name: "Where this guide comes from" })).toBeTruthy();
    expect(within(screen.getByTestId("pet-beasts")).getByText(countFor({}), HIDDEN)).toBeTruthy();
  });
});

describe("loading the Hunter pets", () => {
  it.each(["families", "abilities", "beasts"])("shows a skeleton for the %s list, with the switch already there", async (view) => {
    load.mockReturnValueOnce(new Promise(() => undefined));
    await renderApp(`${PAGE}?view=${view}`);
    expect(screen.getByRole("progressbar", { name: "Loading hunter pets" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Families" })).toBeTruthy();
    expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
  });

  it("says when it can't load, and tries again", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    await renderApp(PAGE);
    expect(await screen.findByText("Couldn't load the hunter pets.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /^Cat, / })).toBeTruthy();
  });
});
