import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { AccessibilityInfo } from "react-native";
import { RAID_ENTRY_COPY, RAID_MENU_ROW, RAID_MESSAGES, RAID_TEST_IDS } from "../src/constants/wowRaid";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { RAID_TEST_TITLE, RAID_WEB_ID, testRaidPage } from "../test-support/wowRaidFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-clipboard", () => ({ getStringAsync: jest.fn(), setStringAsync: jest.fn(async () => true) }));

const ENTRY = "/wow-forever/raids";
const LINK = `https://mga.example/wow-forever/raids/${RAID_WEB_ID}`;
const KEY = "A".repeat(43);
const ASK = `GET /wow/raids/${RAID_WEB_ID}`;
const clipboard = jest.mocked(Clipboard.getStringAsync);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");

afterAll(() => announce.mockRestore());

const raidReads = (sent: SentRequest[]) => sent.filter((request) => request.route.includes("/wow/raids/"));
const LABEL = new RegExp(`^${RAID_ENTRY_COPY.label}`);
const field = () => screen.getByLabelText(LABEL);

function api() {
  return serve({ [ASK]: () => ({ status: 200, data: testRaidPage() }) });
}

/** Back to where the test began: the router keeps its place from one test to the next. */
const goBack = () => act(async () => router.back());

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
  clipboard.mockReset();
  announce.mockClear();
});

describe("the raid link screen", () => {
  it("explains where the link comes from, asks for nothing on opening and has no raid in sight", async () => {
    const sent = api();
    await renderApp(ENTRY);
    expect(await screen.findByText(RAID_ENTRY_COPY.explainer)).toBeTruthy();
    expect(screen.getByRole("button", { name: RAID_ENTRY_COPY.paste })).toBeTruthy();
    expect(clipboard).not.toHaveBeenCalled();
    expect(raidReads(sent)).toEqual([]);
  });

  it("keeps Open raid for when there is something to open, and shows no error while typing", async () => {
    api();
    await renderApp(ENTRY);
    await screen.findByTestId(RAID_TEST_IDS.entry);
    expect(screen.getByRole("button", { name: RAID_ENTRY_COPY.open }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(field(), "not a link");
    expect(screen.getByRole("button", { name: RAID_ENTRY_COPY.open }).props.accessibilityState.disabled).toBe(false);
    expect(screen.queryByText(RAID_ENTRY_COPY.notALink)).toBeNull();
  });

  it.each([
    ["its link", LINK],
    ["its bare id", RAID_WEB_ID],
  ])("opens the raid from %s and empties the field", async (_name, text) => {
    api();
    await renderApp(ENTRY);
    await fireEvent.changeText(await screen.findByLabelText(LABEL), text);
    await fireEvent.press(screen.getByRole("button", { name: RAID_ENTRY_COPY.open }));
    expect(await screen.findByTestId(RAID_TEST_IDS.header)).toBeTruthy();
    expect(screen).toHavePathname(`${ENTRY}/${RAID_WEB_ID}`);
    expect(screen.getByRole("header", { name: RAID_TEST_TITLE })).toBeTruthy();
    await goBack();
    expect(field().props.value).toBe("");
  });

  it("opens from the keyboard's Go key too", async () => {
    api();
    await renderApp(ENTRY);
    await fireEvent.changeText(await screen.findByLabelText(LABEL), LINK);
    await fireEvent(field(), "submitEditing");
    expect(await screen.findByTestId(RAID_TEST_IDS.header)).toBeTruthy();
    await goBack();
  });

  it("says a link to the groups opens the raid at its groups", async () => {
    api();
    await renderApp(ENTRY);
    await fireEvent.changeText(await screen.findByLabelText(LABEL), `${LINK}#groups`);
    await fireEvent.press(screen.getByRole("button", { name: RAID_ENTRY_COPY.open }));
    await screen.findByTestId(RAID_TEST_IDS.header);
    expect(screen).toHaveSearchParams({ webId: RAID_WEB_ID, section: "groups" });
    await goBack();
  });

  it("refuses text that is no raid link with a message under the field, said aloud, and goes nowhere", async () => {
    const sent = api();
    await renderApp(ENTRY);
    await fireEvent.changeText(await screen.findByLabelText(LABEL), "next week's raid");
    await fireEvent.press(screen.getByRole("button", { name: RAID_ENTRY_COPY.open }));
    expect(await screen.findByText(RAID_ENTRY_COPY.notALink)).toBeTruthy();
    expect(screen).toHavePathname(ENTRY);
    expect(raidReads(sent)).toEqual([]);
    await waitFor(() => expect(announce).toHaveBeenCalledWith(RAID_ENTRY_COPY.notALink, { queue: true }));
    expect(field().props.value).toBe("next week's raid");
  });

  it("takes the error away as soon as the text changes", async () => {
    api();
    await renderApp(ENTRY);
    await fireEvent.changeText(await screen.findByLabelText(LABEL), "x");
    await fireEvent.press(screen.getByRole("button", { name: RAID_ENTRY_COPY.open }));
    await screen.findByText(RAID_ENTRY_COPY.notALink);
    await fireEvent.changeText(field(), "xy");
    expect(screen.queryByText(RAID_ENTRY_COPY.notALink)).toBeNull();
  });
});

describe("Paste", () => {
  it("says there is nothing to paste when the clipboard is empty", async () => {
    api();
    clipboard.mockResolvedValue("  ");
    await renderApp(ENTRY);
    await fireEvent.press(await screen.findByRole("button", { name: RAID_ENTRY_COPY.paste }));
    expect(await screen.findByText(RAID_ENTRY_COPY.nothingToPaste)).toBeTruthy();
    expect(screen).toHavePathname(ENTRY);
  });

  it("opens the raid at once from a pasted link", async () => {
    api();
    clipboard.mockResolvedValue(LINK);
    await renderApp(ENTRY);
    await fireEvent.press(await screen.findByRole("button", { name: RAID_ENTRY_COPY.paste }));
    expect(await screen.findByTestId(RAID_TEST_IDS.header)).toBeTruthy();
    expect(screen).toHavePathname(`${ENTRY}/${RAID_WEB_ID}`);
    await goBack();
  });

  it("refuses pasted text that is no raid link", async () => {
    api();
    clipboard.mockResolvedValue("hello");
    await renderApp(ENTRY);
    await fireEvent.press(await screen.findByRole("button", { name: RAID_ENTRY_COPY.paste }));
    expect(await screen.findByText(RAID_ENTRY_COPY.notALink)).toBeTruthy();
  });

  it("cuts a planner link put straight into the field down to the raid, so its key is never in the field", async () => {
    api();
    await renderApp(ENTRY);
    await fireEvent.changeText(await screen.findByLabelText(LABEL), `${LINK}/plan#k=${KEY}`);
    expect(field().props.value).toBe(RAID_WEB_ID);
    expect(screen.getByText(RAID_ENTRY_COPY.plannerNote)).toBeTruthy();
    expect(screen.queryByDisplayValue(new RegExp(KEY))).toBeNull();
  });

  it("says aloud, once, that the field became a planner link", async () => {
    api();
    await renderApp(ENTRY);
    await fireEvent.changeText(await screen.findByLabelText(LABEL), `${LINK}/plan#k=${KEY}`);
    await waitFor(() => expect(announce).toHaveBeenCalledWith(RAID_ENTRY_COPY.plannerNote, { queue: true }));
    await fireEvent.changeText(field(), `${LINK}/plan#k=${KEY}x`);
    expect(announce.mock.calls.filter(([message]) => message === RAID_ENTRY_COPY.plannerNote)).toHaveLength(1);
  });

  it("says so, aloud too, when the clipboard can't be read", async () => {
    api();
    clipboard.mockRejectedValue(new Error("denied"));
    await renderApp(ENTRY);
    await fireEvent.press(await screen.findByRole("button", { name: RAID_ENTRY_COPY.paste }));
    expect(await screen.findByText(RAID_ENTRY_COPY.clipboardFailed)).toBeTruthy();
    await waitFor(() => expect(announce).toHaveBeenCalledWith(RAID_ENTRY_COPY.clipboardFailed, { queue: true }));
    expect(screen).toHavePathname(ENTRY);
  });

  it("cuts a pasted planner link down to the raid and waits for the button, so its key is never kept", async () => {
    const sent = api();
    clipboard.mockResolvedValue(`${LINK}/plan#k=${KEY}`);
    await renderApp(ENTRY);
    await fireEvent.press(await screen.findByRole("button", { name: RAID_ENTRY_COPY.paste }));
    expect(await screen.findByText(RAID_ENTRY_COPY.plannerNote)).toBeTruthy();
    expect(field().props.value).toBe(RAID_WEB_ID);
    expect(screen).toHavePathname(ENTRY);
    await fireEvent.press(screen.getByRole("button", { name: RAID_ENTRY_COPY.open }));
    expect(await screen.findByTestId(RAID_TEST_IDS.header)).toBeTruthy();
    expect(screen.queryByDisplayValue(new RegExp(KEY))).toBeNull();
    expect(screen.queryByText(new RegExp(KEY))).toBeNull();
    expect(raidReads(sent)).toHaveLength(1);
    // Nothing that was sent (route, body, query, headers) carries the leader's key.
    expect(JSON.stringify(sent)).not.toContain(KEY);
    expect(JSON.stringify(sent)).not.toContain("#k=");
    await goBack();
  });
});

describe("a link the server doesn't know", () => {
  it("goes back to the one link screen it came from, not on top of another", async () => {
    serve({ [ASK]: () => ({ status: 404, data: { detail: "no" } }) });
    await renderApp(ENTRY);
    await fireEvent.changeText(await screen.findByLabelText(LABEL), LINK);
    await fireEvent.press(screen.getByRole("button", { name: RAID_ENTRY_COPY.open }));
    await fireEvent.press(await screen.findByRole("button", { name: RAID_MESSAGES.openAnother }));
    await waitFor(() => expect(screen).toHavePathname(ENTRY));
    expect(screen.getAllByTestId(RAID_TEST_IDS.entry, { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.queryByTestId(RAID_TEST_IDS.notFound)).toBeNull();
    expect(field().props.value).toBe("");
  });
});

describe("the WoW menu's raid link row", () => {
  it("sits in the Gear section, with Raid preparation, and opens the entry screen", async () => {
    api();
    await renderApp("/wow-forever");
    const row = await screen.findByRole("button", { name: `${RAID_MENU_ROW.label}, ${RAID_MENU_ROW.description}` });
    const gear = screen.getByRole("header", { name: "Gear" }).parent;
    expect(gear).toBeTruthy();
    expect(within(gear as NonNullable<typeof gear>).getByRole("button", { name: `${RAID_MENU_ROW.label}, ${RAID_MENU_ROW.description}` })).toBe(row);
    await fireEvent.press(row);
    expect(await screen.findByTestId(RAID_TEST_IDS.entry)).toBeTruthy();
    expect(screen).toHavePathname(ENTRY);
    await goBack();
  });
});
