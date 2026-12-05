import { MACRO_CLASS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/macros/macroClassFilter";
import { MACRO_NAMES } from "@mygamingassistant/api-client/wow/data/macros/macroNames";
import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { MACRO_TIPS } from "@mygamingassistant/api-client/wow/data/macros/macroTemplates";
import { SYNTAX_NOTES } from "@mygamingassistant/api-client/wow/data/macros/macroSyntaxNotes";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { ALL_MACROS, macroClassGroups } from "@mygamingassistant/api-client/wow/lib/macros/macroCatalog";
import { lightToneColors } from "@platform/mobile/src/theme/toneColors";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { AccessibilityInfo, Keyboard, Share, StyleSheet } from "react-native";
import { WOW_FOOTER_TEST_ID } from "../src/constants/wowFooter";
import { WOW_FIELD_CLEARANCE } from "../src/constants/wowForm";
import { MACRO_TEXT_TEST_ID } from "../src/constants/macroActions";
import { MACRO_CARD_TEST_ID, MACRO_MESSAGES, MACROS_TEST_ID, MACRO_WARNING_ANNOUNCE_DELAY_MS } from "../src/constants/wowMacros";
import { WOW_STORAGE_FILE } from "../src/constants/wowPlatform";
import { createFileStorage } from "../src/lib/wowPlatform/createFileStorage";
import { renderApp } from "../test-support/renderApp";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));
// The client's names, less one a macro uses: no macro in the real data fails the check.
jest.mock("@mygamingassistant/api-client/wow/data/macros/macroNames", () => {
  const actual = jest.requireActual("@mygamingassistant/api-client/wow/data/macros/macroNames").MACRO_NAMES;
  const warlock = actual.classes.warlock.filter((name: string) => name !== "Fear");
  return { MACRO_NAMES: { ...actual, classes: { ...actual.classes, warlock } } };
});

const PAGE = "/wow-forever/macros";
const clipboard = jest.mocked(Clipboard.setStringAsync);
const share = jest.spyOn(Share, "share");
const dismiss = jest.spyOn(Keyboard, "dismiss");
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");

const countOf = (filter: Parameters<typeof macroClassGroups>[0]) =>
  MACRO_MESSAGES.macroCount(macroClassGroups(filter).flatMap((group) => group.kinds.flatMap((kind) => kind.macros)).length);

function card(title: string) {
  const found = screen.getAllByTestId(MACRO_CARD_TEST_ID).find((each) => within(each).queryByRole("header", { name: title }));
  if (!found) throw new Error(`no card for ${title}`);
  return found;
}

const textOf = (title: string) => within(card(title)).getByTestId(MACRO_TEXT_TEST_ID).props.children as string;

async function pickClass(name: string) {
  await fireEvent.press(screen.getByRole("button", { name: /^Class, / }));
  await fireEvent.press(screen.getByRole("radio", { name }));
}

const tab = (name: string) => screen.getByRole("tab", { name });
const spellField = () => screen.getByLabelText("Your spell name");
const mobField = () => screen.getByLabelText(/^Mob name \(one per line, up to 5\)/);

afterEach(() => jest.useRealTimers());

beforeEach(() => {
  getWowPlatform().storage.remove(MACRO_CLASS_STORAGE_KEY);
  clipboard.mockReset();
  clipboard.mockResolvedValue(true);
  share.mockReset();
  share.mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
  dismiss.mockClear();
  announce.mockClear();
});

describe("the way into the macros", () => {
  it("opens from the menu, and Back returns there however many lists were looked at", async () => {
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: "Macros, Class, hover-cast and tag macros to copy." }));
    expect(screen).toHavePathname(PAGE);
    expect(screen.getByRole("tab", { name: "By class", selected: true })).toBeTruthy();
    expect(screen.getByText(countOf("all"))).toBeTruthy();
    await fireEvent.press(tab("Hover-cast"));
    await fireEvent.press(tab("Tag a mob"));
    expect(screen).toHaveSearchParams({ view: "tag" });
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("tells a screen reader which list is there now, and leaves the default out of the address", async () => {
    await renderApp(PAGE);
    expect(announce).not.toHaveBeenCalled();
    await fireEvent.press(tab("Hover-cast"));
    expect(announce).toHaveBeenLastCalledWith("Hover-cast macros (mouseover)", { queue: true });
    expect(dismiss).toHaveBeenCalled();
    await fireEvent.press(tab("Tag a mob"));
    expect(announce).toHaveBeenLastCalledWith("Tag a mob first", { queue: true });
    await fireEvent.press(tab("By class"));
    expect(announce).toHaveBeenLastCalledWith("Ready-made macros by class", { queue: true });
    expect(screen).toHaveSearchParams({});
  });

  it("ends every list with where it comes from and the footer, and offers no addon", async () => {
    for (const query of ["?class=druid", "?view=hover", "?view=tag"]) {
      const app = await renderApp(`${PAGE}${query}`);
      expect(screen.getByRole("button", { name: "Where this comes from" })).toBeTruthy();
      expect(screen.getByTestId(WOW_FOOTER_TEST_ID)).toBeTruthy();
      expect(screen.queryByText(/addon (download|zip)|download the addon|PvP log/i)).toBeNull();
      await app.unmount();
    }
  });

  it("says what the names were checked against, and that nothing was tested in game", async () => {
    await renderApp(`${PAGE}?class=druid`);
    await fireEvent.press(screen.getByRole("button", { name: "Where this comes from" }));
    expect(screen.getByText(new RegExp(`build ${MACRO_NAMES.clientBuild}\\).*no macro has been tested in game.*\\(Unconfirmed\\)`))).toBeTruthy();
  });

  it("explains how to make a macro from a phone", async () => {
    await renderApp(PAGE);
    await fireEvent.press(screen.getByRole("button", { name: "How to make a macro" }));
    expect(screen.getByText(`3. ${MACRO_MESSAGES.pasteStep}`)).toBeTruthy();
    expect(screen.getByText(`• ${MACRO_TIPS[0]}`)).toBeTruthy();
    expect(screen.queryByText(/Press Copy on a macro here/)).toBeNull();
  });
});

describe("the macros by class", () => {
  it("picks a class without adding to Back, keeping the list in the address, and remembers it", async () => {
    await renderApp("/wow-forever");
    await act(async () => router.push(`${PAGE}?view=class`));
    await pickClass("Warlock");
    expect(screen).toHaveSearchParams({ view: "class", class: "warlock" });
    expect(screen.getByText(countOf("warlock"))).toBeTruthy();
    expect(announce).toHaveBeenLastCalledWith(countOf("warlock"), { queue: true });
    expect(createFileStorage(WOW_STORAGE_FILE).read(MACRO_CLASS_STORAGE_KEY)).toBe('"warlock"');
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("keeps the class while other lists are looked at", async () => {
    await renderApp(`${PAGE}?class=warlock`);
    await fireEvent.press(tab("Tag a mob"));
    expect(screen).toHaveSearchParams({ class: "warlock", view: "tag" });
    await fireEvent.press(tab("By class"));
    expect(screen.getByRole("button", { name: "Class, Warlock" })).toBeTruthy();
  });

  it("opens on the class picked last time, unless the link names another", async () => {
    getWowPlatform().storage.write(MACRO_CLASS_STORAGE_KEY, '"warlock"');
    const app = await renderApp(PAGE);
    expect(screen.getByRole("button", { name: "Class, Warlock" })).toBeTruthy();
    await app.unmount();
    await renderApp(`${PAGE}?class=druid`);
    expect(screen.getByRole("button", { name: "Class, Druid" })).toBeTruthy();
    await pickClass("All classes");
    expect(screen).toHaveSearchParams({});
    expect(screen.getByRole("header", { name: "Druid" })).toBeTruthy();
  });

  it("shows a macro's length, that its names check out, and what isn't confirmed", async () => {
    await renderApp(`${PAGE}?class=warlock`);
    const checked = card("Devour Magic on mouseover");
    expect(within(checked).getByText(`${textOf("Devour Magic on mouseover").length} / 255 characters · names checked`)).toBeTruthy();
    expect(within(checked).getByText(SYNTAX_NOTES.petCast)).toBeTruthy();
    expect(within(checked).getByRole("button", { name: /^Unconfirmed/ })).toBeTruthy();
    expect(within(checked).getByTestId(MACRO_TEXT_TEST_ID).props.selectable).toBe(true);
    // A macro that casts nothing by name has no names to check.
    expect(within(card("Pet attack on mouseover")).getByText(`${textOf("Pet attack on mouseover").length} / 255 characters`)).toBeTruthy();
  });

  it("warns when the game files don't have a name", async () => {
    await renderApp(`${PAGE}?class=warlock`);
    const broken = card("Fear (Warlock)");
    expect(within(broken).getByText("Not in the game files: Fear")).toBeTruthy();
    expect(within(broken).queryByText(/names checked/)).toBeNull();
  });
});

describe("taking a macro to the game", () => {
  const TITLE = "Corruption (Warlock)";
  const TEXT = ALL_MACROS.find((macro) => macro.title === TITLE)!.text;

  it("copies it, and says so", async () => {
    await renderApp(`${PAGE}?class=warlock`);
    await fireEvent.press(screen.getByRole("button", { name: `Copy macro: ${TITLE}` }));
    expect(clipboard).toHaveBeenCalledWith(TEXT);
    expect(await screen.findByText(`Copied "${TITLE}"`)).toBeTruthy();
  });

  it("says how to get the text when the phone won't copy", async () => {
    clipboard.mockRejectedValue(new Error("refused"));
    await renderApp(`${PAGE}?class=warlock`);
    await fireEvent.press(screen.getByRole("button", { name: `Copy macro: ${TITLE}` }));
    expect(await screen.findByText(`Couldn't copy "${TITLE}". Press and hold the text to select it.`)).toBeTruthy();
  });

  it("shares its text, with the keyboard put away first", async () => {
    await renderApp(`${PAGE}?view=hover`);
    dismiss.mockClear();
    await fireEvent.press(screen.getByRole("button", { name: "Share macro: Hover cast only" }));
    expect(share).toHaveBeenCalledWith({ message: "#showtooltip\n/cast [@mouseover,exists,nodead] Spell Name" });
    expect(dismiss).toHaveBeenCalled();
  });

  it("says when sharing won't open", async () => {
    share.mockRejectedValue(new Error("no share sheet"));
    await renderApp(`${PAGE}?class=warlock`);
    await fireEvent.press(screen.getByRole("button", { name: `Share macro: ${TITLE}` }));
    expect(await screen.findByText(`Couldn't share "${TITLE}". Copy it instead.`)).toBeTruthy();
  });
});

describe("going between the lists", () => {
  // Kept on screen out of sight, each list is still scrolled where it was left.
  it("keeps each list as it was left rather than starting it again", async () => {
    await renderApp(PAGE);
    const classList = screen.getByTestId(`${MACROS_TEST_ID}-class`);
    await fireEvent.press(tab("Hover-cast"));
    expect(screen.queryByTestId(`${MACROS_TEST_ID}-class`)).toBeNull();
    expect(screen.getByTestId(`${MACROS_TEST_ID}-class`, { includeHiddenElements: true })).toBe(classList);
    expect(screen.queryByTestId(`${MACROS_TEST_ID}-tag`, { includeHiddenElements: true })).toBeNull();
    await fireEvent.press(tab("By class"));
    expect(screen.getByTestId(`${MACROS_TEST_ID}-class`)).toBe(classList);
    expect(screen.queryByTestId(`${MACROS_TEST_ID}-hover`)).toBeNull();
  });

  // iOS ignores a tap on the status bar when more than one scroll view would answer it.
  it("lets only the list showing answer a tap on the status bar", async () => {
    await renderApp(PAGE);
    await fireEvent.press(tab("Hover-cast"));
    await fireEvent.press(tab("Tag a mob"));
    const answers = () =>
      ["class", "hover", "tag"].map((view) => screen.getByTestId(`${MACROS_TEST_ID}-${view}`, { includeHiddenElements: true }).props.scrollsToTop);
    expect(answers()).toEqual([false, false, true]);
    await fireEvent.press(tab("By class"));
    expect(answers()).toEqual([true, false, false]);
  });

  it("says nothing about a macro that's over the limit once another list is showing", async () => {
    jest.useFakeTimers();
    await renderApp(`${PAGE}?view=tag`);
    await fireEvent.changeText(mobField(), ["a", "b", "c", "d"].map((letter) => letter.repeat(50)).join("\n"));
    await fireEvent.press(tab("Hover-cast"));
    announce.mockClear();
    await act(async () => jest.advanceTimersByTime(MACRO_WARNING_ANNOUNCE_DELAY_MS));
    expect(announce).not.toHaveBeenCalledWith(expect.stringMatching(/^Too long/), expect.anything());
  });
});

describe("the hover-cast builder", () => {
  it("fills all three shapes as the spell is typed, counting against the limit", async () => {
    await renderApp(`${PAGE}?view=hover`);
    expect(screen.getAllByTestId(MACRO_CARD_TEST_ID)).toHaveLength(3);
    expect(textOf("Hover cast on a friend")).toMatch(/\[@player\] Spell Name$/);
    expect(screen.getByTestId("character-counter", { includeHiddenElements: true }).props.children).toBe("0 / 60");
    expect(spellField().props.maxLength).toBe(60);
    await fireEvent.changeText(spellField(), "Flash Heal");
    expect(textOf("Hover cast only")).toBe("#showtooltip\n/cast [@mouseover,exists,nodead] Flash Heal");
    expect(screen.getByTestId("character-counter", { includeHiddenElements: true }).props.children).toBe("10 / 60");
  });

  it("keeps what was typed while another list is looked at", async () => {
    await renderApp(`${PAGE}?view=hover`);
    await fireEvent.changeText(spellField(), "Renew");
    await fireEvent.press(tab("Tag a mob"));
    await fireEvent.changeText(mobField(), "Hogger");
    await fireEvent.press(tab("Hover-cast"));
    expect(spellField().props.value).toBe("Renew");
    await fireEvent.press(tab("Tag a mob"));
    expect(mobField().props.value).toBe("Hogger");
  });

  it("puts the keyboard away before a sheet covers the field", async () => {
    await renderApp(`${PAGE}?view=hover`);
    for (const row of ["How to make a macro", "Where this comes from", "How to read these tags"]) {
      dismiss.mockClear();
      await fireEvent.press(screen.getByRole("button", { name: row }));
      expect(dismiss).toHaveBeenCalled();
      await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    }
  });
});

describe("a builder's keyboard", () => {
  it.each(["hover", "tag"])("leaves room under the field typed in for its hint and count (%s)", async (view) => {
    await renderApp(`${PAGE}?view=${view}`);
    expect(screen.getByTestId(`${MACROS_TEST_ID}-${view}`).props.bottomOffset).toBe(WOW_FIELD_CLEARANCE);
  });
});

describe("the tag macro", () => {
  const counters = () => screen.getAllByTestId("character-counter", { includeHiddenElements: true }).map((each) => each.props.children);
  const skull = () => screen.getByRole("switch", { name: /^Put a skull on it too/ });

  it("targets the mobs typed, with the spell and the skull asked for", async () => {
    await renderApp(`${PAGE}?view=tag`);
    expect(textOf("Tag macro")).toContain("/targetexact Mob Name");
    expect(counters()).toEqual(["0 of 5 names", "10 / 60"]);
    await fireEvent.changeText(mobField(), "  Mor'Ladim \nHogger");
    await fireEvent.changeText(screen.getByLabelText("Spell to tag with"), "Immolate");
    await fireEvent.press(skull());
    expect(textOf("Tag macro")).toBe(
      "#showtooltip Immolate\n/cleartarget\n/targetexact Mor'Ladim\n/targetexact Hogger\n/stopmacro [noexists][dead]\n/script SetRaidTarget(\"target\",8)\n/cast Immolate",
    );
    expect(counters()).toEqual(["2 of 5 names", "8 / 60"]);
    expect(screen.queryByText(MACRO_MESSAGES.extraMobs)).toBeNull();
  });

  it("shows what an emptied spell field casts", async () => {
    await renderApp(`${PAGE}?view=tag`);
    await fireEvent.changeText(screen.getByLabelText("Spell to tag with"), "");
    expect(screen.getByLabelText("Spell to tag with").props.placeholder).toBe("Corruption");
    expect(textOf("Tag macro")).toContain("/cast Corruption");
  });

  // Under the field itself, where the keyboard can't cover it.
  it("says under the field when names are left out or cut short", async () => {
    await renderApp(`${PAGE}?view=tag`);
    await fireEvent.changeText(mobField(), "a\nb\nc\nd\ne\nf");
    expect(counters()[0]).toBe("5 of 5 names");
    expect(screen.getByText("Only the first 5 are used.")).toBeTruthy();
    expect(mobField().props.accessibilityLabel).toContain("error: Only the first 5 are used.");
    expect(screen.queryByText(MACROS_COPY.tagNamesHint)).toBeNull();
    await fireEvent.changeText(mobField(), `a\nb\nc\nd\n${"x".repeat(61)}\nf`);
    expect(screen.getByText("Only the first 5 are used. A name is cut off after 60 characters.")).toBeTruthy();
    await fireEvent.changeText(mobField(), "a");
    expect(screen.queryByText(/Only the first 5|cut off after/)).toBeNull();
    expect(screen.getByText(MACROS_COPY.tagNamesHint)).toBeTruthy();
  });

  it("warns of a macro over the limit, and reads it out once the typing stops", async () => {
    jest.useFakeTimers();
    await renderApp(`${PAGE}?view=tag`);
    expect(screen.queryByText(/^Too long for one macro/)).toBeNull();
    await fireEvent.changeText(mobField(), ["a", "b", "c", "d"].map((letter) => letter.repeat(50)).join("\n"));
    const warning = `Too long for one macro (${textOf("Tag macro").length} of 255 characters). Remove a name, or the skull.`;
    // In the card, above Copy and Share, and the count under the text says so too.
    expect(within(card("Tag macro")).getByText(warning)).toBeTruthy();
    const inOrder = within(card("Tag macro")).getAllByText(/^(Too long for one macro.*|Copy)$/).map((each) => each.props.children);
    expect(inOrder).toEqual([warning, "Copy"]);
    const count = within(card("Tag macro")).getByText(`${textOf("Tag macro").length} / 255 characters`);
    expect(StyleSheet.flatten(count.props.style).color).toBe(lightToneColors.warning.foreground);
    // Not at the letter that tipped it over.
    expect(announce).not.toHaveBeenCalledWith(warning, { queue: true });
    await fireEvent.press(skull());
    const longer = `Too long for one macro (${textOf("Tag macro").length} of 255 characters). Remove a name, or the skull.`;
    expect(announce).not.toHaveBeenCalledWith(longer, { queue: true });
    await act(async () => jest.advanceTimersByTime(MACRO_WARNING_ANNOUNCE_DELAY_MS));
    expect(announce).toHaveBeenLastCalledWith(longer, { queue: true });
  });
});
