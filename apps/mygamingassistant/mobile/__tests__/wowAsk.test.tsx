import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { ASK_EXAMPLES } from "@mygamingassistant/api-client/wow/data/ask/askExamples";
import { ASK_LIMITS, ASK_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/ask/askLimits";
import { ASK_ERROR_DETAIL } from "@mygamingassistant/api-client/wow/data/ask/askErrorDetails";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { removeVisitText } from "@mygamingassistant/api-client/wow/lib/platform/visitStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { isRoutablePlace } from "@mygamingassistant/api-client/wow/lib/ask/askLinks";
import { loadWorldMap } from "@mygamingassistant/api-client/wow/worldMap/loadWorldMap";
import { buildPlaces, findPlaces } from "@mygamingassistant/api-client/wow/worldMap/places";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { passChallenge } from "@platform/mobile/test-support/turnstile";
import { webViewMounts } from "@platform/mobile/test-support/mockWebView";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { setFontScale } from "@platform/mobile/test-support/fontScale";
import { AccessibilityInfo, Dimensions, Keyboard, PixelRatio, StyleSheet } from "react-native";
import { ASK_LAYOUT, ASK_MESSAGES, ASK_TEST_ID, ASK_TEST_IDS } from "../src/constants/wowAsk";
import { store } from "../src/lib/store";
import { wowPhoneHref } from "../src/utils/wowPhoneHref";
import { failureReply, scriptedRelay, textReply, toolReply } from "../test-support/wowAskRelay";
import { renderApp } from "../test-support/renderApp";
import { spyOnWalkGraph, walkFile } from "../test-support/wowWalkFiles";
import { resetLoadedWalkGraphs } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import { SERVER_STATUS_COPY } from "@mygamingassistant/api-client/wow/data/serverStatus/serverStatusCopy";
import { liveStatus } from "../test-support/wowStatusFixtures";
import { priceList } from "../test-support/wowPriceFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("../src/utils/wowPhoneHref", () => ({ wowPhoneHref: jest.fn(jest.requireActual("../src/utils/wowPhoneHref").wowPhoneHref) }));
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("@mygamingassistant/api-client/wow/worldMap/loadWorldMap", () => ({
  loadWorldMap: jest.fn(jest.requireActual("@mygamingassistant/api-client/wow/worldMap/loadWorldMap").loadWorldMap),
}));

const PAGE = "/wow-forever/ask";
const TURN = "POST /wow/chat/turn";
const HIDDEN = { includeHiddenElements: true };
const T = ASK_TEST_IDS;
const COUNTER = "character-counter";
const QUESTION = "Where's the closest warlock trainer if I'm in Desolace?";
const DESOLACE = 1443;
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
const announceQueued = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
const dismissKeyboard = jest.spyOn(Keyboard, "dismiss");
const loadMap = jest.mocked(loadWorldMap);
const walkGraph = spyOnWalkGraph();
const DESOLACE_PLAYER = { faction: FACTION.alliance, classId: "warlock", zoneId: DESOLACE, level: 20, position: { x: 50, y: 50 }, characterSlug: null };
const KALIMDOR = 1;

async function open() {
  await renderApp(PAGE);
  await screen.findByTestId(T.empty, HIDDEN);
}

const typeQuestion = (text = QUESTION) => fireEvent.changeText(screen.getByTestId(T.input), text);
const send = () => fireEvent.press(screen.getByTestId(T.send));
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
/** Lets the bundled game data finish loading, which a question waits for. */
const dataReady = () => act(async () => jest.advanceTimersByTimeAsync(500));

/** The person passes the human check, writes `text` and taps Send. */
async function ask(text = QUESTION) {
  await passChallenge("token-1");
  await typeQuestion(text);
  await send();
}

/** An answer held back until the test lets it go, to see what the screen shows meanwhile. */
function heldRelay(reply: ReturnType<typeof textReply>) {
  let release: () => void = () => undefined;
  const bodies: Record<string, unknown>[] = [];
  const route = (body: Record<string, unknown>) => {
    bodies.push(body);
    return new Promise<typeof reply>((resolve) => {
      release = () => resolve(reply);
    });
  };
  return { route, bodies, release: () => act(async () => release()) };
}

beforeEach(() => {
  removeVisitText(ASK_STORAGE_KEY);
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  webViewMounts.count = 0;
  loadMap.mockClear();
  resetLoadedWalkGraphs();
  walkGraph.mockReset();
  walkGraph.mockImplementation(async (mapId) => walkFile(mapId));
  announce.mockClear();
  announceQueued.mockClear();
  dismissKeyboard.mockClear();
});

describe("opening Ask", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    serve({});
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Ask, Ask where things are/ }));
    expect(await screen.findByTestId(ASK_TEST_ID, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });

  it("shows the loading outline while the map loads, then the examples and an empty box with its count", async () => {
    serve({});
    let finish: () => void = () => undefined;
    const real = jest.requireActual<typeof import("@mygamingassistant/api-client/wow/worldMap/loadWorldMap")>("@mygamingassistant/api-client/wow/worldMap/loadWorldMap").loadWorldMap;
    loadMap.mockImplementationOnce(() => new Promise((resolve) => (finish = () => resolve(real()))));
    await renderApp(PAGE);
    expect(await screen.findByTestId(T.skeleton, HIDDEN)).toBeTruthy();
    await act(async () => finish());
    expect(await screen.findByTestId(T.empty, HIDDEN)).toBeTruthy();
    expect(screen.queryByTestId(T.skeleton)).toBeNull();
    expect(screen.getByText(ASK_COPY.subtitle)).toBeTruthy();
    expect(screen.getAllByTestId(T.example)).toHaveLength(ASK_EXAMPLES.length);
    expect(screen.getByTestId(COUNTER, HIDDEN).children.join("")).toBe(ASK_COPY.counter(0));
    expect(screen.getByTestId(T.send).props.accessibilityState.disabled).toBe(true);
  });

  it("says when the map couldn't load, and tries again in place", async () => {
    serve({});
    loadMap.mockRejectedValueOnce(new Error("offline"));
    await renderApp(PAGE);
    expect(await screen.findByText(ASK_COPY.loadError)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByTestId(T.empty, HIDDEN)).toBeTruthy();
    expect(screen.queryByText(ASK_COPY.loadError)).toBeNull();
  });
});

describe("the question box", () => {
  it("counts what's typed against the limit and sends only a question with something in it", async () => {
    serve({});
    await open();
    await typeQuestion("hi");
    expect(screen.getByTestId(COUNTER, HIDDEN).children.join("")).toBe(ASK_COPY.counter(2));
    expect(screen.getByTestId(T.input).props.maxLength).toBe(ASK_LIMITS.questionMaxChars);
    expect(screen.getByTestId(T.send).props.accessibilityState.disabled).toBe(false);
    await typeQuestion("   ");
    expect(screen.getByTestId(T.send).props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId(T.send).props.accessibilityHint).toBe(ASK_MESSAGES.sendNeedsText);
  });
});

describe("the largest text sizes", () => {
  it("keeps the question box to a share of the screen, so the answer and Send keep room", async () => {
    const fontScale = jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(6);
    try {
      await open();
      const { height } = Dimensions.get("window");
      const { maxHeight } = StyleSheet.flatten(screen.getByTestId(T.input).props.style) as { maxHeight: number };
      expect(maxHeight).toBeLessThanOrEqual(height * ASK_LAYOUT.composerMaxScreenShare);
    } finally {
      fontScale.mockRestore();
    }
  });

  it.each([2, 3.5])("never draws the empty box taller than its cap at text size %s, through the real field", async (scale) => {
    setFontScale(scale);
    const pixelFontScale = jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(scale);
    try {
      await open();
      const { height } = Dimensions.get("window");
      const { minHeight, maxHeight } = StyleSheet.flatten(screen.getByTestId(T.input).props.style) as { minHeight: number; maxHeight: number };
      expect(minHeight).toBeLessThanOrEqual(maxHeight);
      expect(minHeight).toBeLessThanOrEqual(height * ASK_LAYOUT.composerMaxScreenShare);
    } finally {
      pixelFontScale.mockRestore();
      setFontScale(1);
    }
  });

  it.each([1, 2])("starts below its cap while empty, at text size %s on a tall window (at the largest sizes the two meet)", async (scale) => {
    setFontScale(scale);
    const pixelFontScale = jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(scale);
    try {
      await open();
      const { minHeight, maxHeight } = StyleSheet.flatten(screen.getByTestId(T.input).props.style) as { minHeight: number; maxHeight: number };
      expect(minHeight).toBeLessThan(maxHeight);
    } finally {
      pixelFontScale.mockRestore();
      setFontScale(1);
    }
  });

  it("lets the box grow to several lines at the normal text size", async () => {
    await open();
    const { maxHeight } = StyleSheet.flatten(screen.getByTestId(T.input).props.style) as { maxHeight: number };
    expect(maxHeight).toBeGreaterThan(ASK_LAYOUT.composerLineHeightFactor * 3 * 10);
  });
});

describe("asking", () => {
  it("puts the keyboard away when an example is tapped, as Send does", async () => {
    serve({ [TURN]: scriptedRelay(textReply("Over in Ironforge.")).route });
    await open();
    await passChallenge("token-1");
    await fireEvent.press(screen.getAllByTestId(T.example)[0]);
    expect(dismissKeyboard).toHaveBeenCalled();
    expect(await screen.findByText("Over in Ironforge.")).toBeTruthy();
  });

  it("shows Sending… and Cancel the moment Send is tapped, then the answer", async () => {
    const relay = heldRelay(textReply("Over in Ironforge."));
    serve({ [TURN]: relay.route });
    await open();
    await ask();
    expect(dismissKeyboard).toHaveBeenCalled();
    const sendButton = screen.getByTestId(T.send);
    expect(sendButton.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(within(sendButton).getByText(ASK_COPY.sending)).toBeTruthy();
    expect(screen.getByTestId(T.progress)).toBeTruthy();
    expect(screen.getByText(ASK_COPY.thinking)).toBeTruthy();
    expect(screen.getByTestId(T.cancel)).toBeTruthy();
    expect(screen.getByTestId(T.question).props.accessibilityLabel).toBe(`${ASK_COPY.you}: ${QUESTION}`);
    expect(screen.getByTestId(T.input).props.value).toBe("");
    await relay.release();
    expect(await screen.findByText("Over in Ironforge.")).toBeTruthy();
    expect(screen.queryByTestId(T.progress)).toBeNull();
    expect(announceQueued).toHaveBeenCalledWith("Over in Ironforge.", { queue: true });
    expect(screen.getByTestId(T.send).props.accessibilityState.busy).toBe(false);
  });

  it("sends the question with the one human-check token, minted for Ask's own action", async () => {
    const relay = scriptedRelay(textReply("Done."));
    const sent = serve({ [TURN]: relay.route });
    await open();
    expect(screen.getByTestId("webview", HIDDEN).props.source.html).toContain('"action":"wow-chat"');
    await ask();
    await screen.findByText("Done.");
    expect(sent.filter((request) => request.route === TURN).map((request) => request.turnstileToken)).toEqual(["token-1"]);
    expect(relay.bodies[0]).toEqual({ messages: [{ role: "user", content: [{ type: "text", text: QUESTION }] }] });
  });

  it("sends an example question when it is tapped", async () => {
    const relay = scriptedRelay(textReply("Here."));
    serve({ [TURN]: relay.route });
    await open();
    await passChallenge("token-2");
    await fireEvent.press(screen.getAllByTestId(T.example)[0]);
    await screen.findByText("Here.");
    expect(JSON.stringify(relay.bodies[0])).toContain(ASK_EXAMPLES[0]);
  });

  it("puts a cancelled question back in the box, and says so", async () => {
    const relay = heldRelay(textReply("Too late."));
    serve({ [TURN]: relay.route });
    await open();
    await ask();
    await fireEvent.press(screen.getByTestId(T.cancel));
    await settle();
    expect(screen.getByTestId(T.input).props.value).toBe(QUESTION);
    expect(screen.queryByTestId(T.progress)).toBeNull();
    expect(screen.queryByTestId(T.turn)).toBeNull();
    expect(announce).toHaveBeenCalledWith(ASK_MESSAGES.cancelled);
  });

  it("says it is still working once an answer is slow", async () => {
    const relay = heldRelay(textReply("Finally."));
    serve({ [TURN]: relay.route });
    await open();
    await ask();
    expect(screen.queryByText(ASK_COPY.stillWorking)).toBeNull();
    await act(async () => jest.advanceTimersByTimeAsync(ASK_LIMITS.stillWorkingMs));
    expect(screen.getByText(ASK_COPY.stillWorking)).toBeTruthy();
    await relay.release();
    await screen.findByText("Finally.");
  });

  it("keeps the chat when the screen is left and opened again", async () => {
    serve({ [TURN]: scriptedRelay(textReply("Kept.")).route });
    await open();
    await ask();
    await screen.findByText("Kept.");
    await act(async () => router.back());
    await act(async () => router.push(PAGE));
    expect(await screen.findByText("Kept.")).toBeTruthy();
  });

  it("starts a new chat, and gets the old one back with Undo", async () => {
    serve({ [TURN]: scriptedRelay(textReply("First answer.")).route });
    await open();
    await ask();
    await screen.findByText("First answer.");
    await fireEvent.press(screen.getByRole("button", { name: ASK_COPY.newChat }));
    expect(screen.queryByText("First answer.")).toBeNull();
    expect(screen.getByText(ASK_COPY.chatCleared)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: ASK_COPY.undo }));
    expect(screen.getByText("First answer.")).toBeTruthy();
  });
});

describe("when a question isn't answered", () => {
  it("offers Try again, which asks the same question, and leaves nothing of the failed try in the chat", async () => {
    const relay = scriptedRelay(failureReply(500, "chat_failed"), textReply("Second time."));
    serve({ [TURN]: relay.route });
    await open();
    await ask();
    expect(await screen.findByText(ASK_COPY.failure.failed)).toBeTruthy();
    expect(screen.queryByTestId(T.turn)).toBeNull();
    await passChallenge("token-2");
    await fireEvent.press(screen.getByRole("button", { name: ASK_COPY.retry }));
    expect(await screen.findByText("Second time.")).toBeTruthy();
    expect(screen.queryByText(ASK_COPY.failure.failed)).toBeNull();
    expect(relay.bodies).toHaveLength(2);
    expect(relay.bodies[1]).toEqual(relay.bodies[0]);
  });

  it("holds Try again back while the server's Retry-After counts down, and says when the wait is over", async () => {
    const relay = scriptedRelay({ ...failureReply(429, "rate_limited"), headers: { "retry-after": "3" } }, textReply("Back."));
    serve({ [TURN]: relay.route });
    await open();
    await ask();
    expect(await screen.findByText(ASK_COPY.failure.rateLimited)).toBeTruthy();
    expect(screen.getByRole("button", { name: ASK_COPY.retryIn(3) }).props.accessibilityState.disabled).toBe(true);
    await act(async () => jest.advanceTimersByTimeAsync(3000));
    expect(screen.getByRole("button", { name: ASK_COPY.retry }).props.accessibilityState.disabled).toBeFalsy();
    expect(announceQueued).toHaveBeenCalledWith(ASK_MESSAGES.retryReady, { queue: true });
  });

  it("offers no button for the daily limit", async () => {
    serve({ [TURN]: scriptedRelay(failureReply(429, ASK_ERROR_DETAIL.dailyLimit)).route });
    await open();
    await ask();
    expect(await screen.findByText(ASK_COPY.failure.dailyLimit)).toBeTruthy();
    expect(within(screen.getByTestId(T.error)).queryAllByRole("button")).toHaveLength(0);
  });

  it("offers a new chat when the chat has expired", async () => {
    serve({ [TURN]: scriptedRelay(failureReply(409, "chat_ticket_expired")).route });
    await open();
    await ask();
    await screen.findByText(ASK_COPY.failure.chatOver);
    expect(within(screen.getByTestId(T.error)).getByRole("button", { name: ASK_COPY.newChat })).toBeTruthy();
  });

  it("puts a question that is too long back in the box to shorten", async () => {
    serve({ [TURN]: scriptedRelay(failureReply(422, ASK_ERROR_DETAIL.messageTooLong)).route });
    await open();
    await ask();
    await screen.findByText(ASK_COPY.failure.tooLong);
    expect(screen.getByTestId(T.input).props.value).toBe(QUESTION);
  });
});

describe("the cards under an answer", () => {
  /** Claude asks for one tool, the phone runs it, and Claude answers: the card is what the tool found. */
  async function askWithTool(name: string, input: Record<string, unknown>, extra: Record<string, () => { status: number; data: unknown }> = {}) {
    const relay = scriptedRelay(toolReply(name, input), textReply("Here is what I found."));
    serve({ [TURN]: relay.route, ...extra });
    await open();
    await ask();
    await screen.findByText("Here is what I found.");
    return relay;
  }

  it("runs the tool on the phone and sends only its result back, with the ticket of the call that asked", async () => {
    const relay = await askWithTool("dungeon_info", { query: "Deadmines" });
    expect(relay.bodies).toHaveLength(2);
    expect(relay.bodies[1]).toMatchObject({ ticket: "ticket-0" });
    expect(JSON.stringify(relay.bodies[1])).toContain("tool_result");
  });

  it("shows the nearest NPCs on a map, picks one, and opens the World Map's directions to it", async () => {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, DESOLACE_PLAYER);
    await askWithTool("search_npcs", { query: "warlock trainer" });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByTestId(T.map, HIDDEN).props.accessibilityLabel).toMatch(/^Map of .* with the results marked, \d+ spots?$/);
    expect(within(card).queryAllByTestId(T.pin, HIDDEN).length + within(card).queryAllByTestId(T.cluster, HIDDEN).length).toBeGreaterThan(0);
    expect(within(card).getByText(ASK_COPY.pickRow)).toBeTruthy();
    const rows = within(card).getAllByTestId(T.row);
    expect(rows.length).toBeGreaterThan(0);
    await fireEvent.press(rows[0]);
    expect(rows[0].props.accessibilityState.selected).toBe(true);
    expect(within(card).queryByText(ASK_COPY.pickRow)).toBeNull();
    await fireEvent.press(within(card).getByRole("link", { name: /^Route there: / }));
    expect(await screen.findByTestId("wow-map", HIDDEN)).toBeTruthy();
    expect(screen).toHaveSearchParams(expect.objectContaining({ dir: "1" }));
    expect(await screen.findByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
  });

  it("plans the trips over the walking routes of the continent the player is on", async () => {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, DESOLACE_PLAYER);
    await askWithTool("search_npcs", { query: "warlock trainer" });
    expect(walkGraph).toHaveBeenCalledWith(KALIMDOR);
    expect(within(screen.getByTestId(T.card)).getAllByTestId(T.row).length).toBeGreaterThan(0);
  });

  it("still answers, with straight lines, when the walking routes fail to load in the middle of the chat", async () => {
    walkGraph.mockRejectedValue(new Error("offline"));
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, DESOLACE_PLAYER);
    await askWithTool("search_npcs", { query: "warlock trainer" });
    expect(walkGraph).toHaveBeenCalledWith(KALIMDOR);
    expect(within(screen.getByTestId(T.card)).getAllByTestId(T.row).length).toBeGreaterThan(0);
  });

  it("shows places: a zone opens its map with Show on the World Map, the places in it say Route there", async () => {
    await askWithTool("find_places", { query: "Elwynn" });
    const names = within(screen.getByTestId(T.card)).getAllByRole("link").map((link) => String(link.props.accessibilityLabel));
    // What the card should hold comes from the same places the tool searched, so adding a place to the zone doesn't break this.
    const found = findPlaces("Elwynn", buildPlaces(await loadWorldMap()), ASK_LIMITS.cardRows);
    const routable = found.filter((place) => isRoutablePlace(place)).length;
    const [zoneLinks, routeLinks] = [names.filter((name) => name.startsWith(ASK_COPY.showOnMap)), names.filter((name) => !name.startsWith(ASK_COPY.showOnMap))];
    expect(zoneLinks).toEqual([`${ASK_COPY.showOnMap}: Elwynn Forest`]);
    expect(found.length - routable).toBe(zoneLinks.length);
    expect(routeLinks).toHaveLength(routable);
    expect(routeLinks.every((name) => name.startsWith(`${ASK_COPY.routeThere}: `))).toBe(true);
  });

  it("shows items with their details, opening an item sheet", async () => {
    await askWithTool("search_items", { query: "Brawler Gloves" });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByText("Hands · Requires level 23")).toBeTruthy();
    expect(within(card).getByRole("button", { name: /^Brawler Gloves/ })).toBeTruthy();
  });

  it("shows a dungeon's levels and bosses in order, with a link to its page", async () => {
    await askWithTool("dungeon_info", { query: "Deadmines" });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByText(/^Level /)).toBeTruthy();
    expect(within(card).getByText(ASK_COPY.bossesHeading)).toBeTruthy();
    expect(within(card).getByText(/^1\. /)).toBeTruthy();
    await fireEvent.press(within(card).getByRole("link", { name: ASK_COPY.openDungeon }));
    expect(await screen.findByTestId("wow-dungeon", HIDDEN)).toBeTruthy();
  });

  it("names a page the app doesn't have yet as plain text, not a link", async () => {
    const realHref = jest.requireActual<{ wowPhoneHref: typeof wowPhoneHref }>("../src/utils/wowPhoneHref").wowPhoneHref;
    jest.mocked(wowPhoneHref).mockImplementation((href) => (href.includes("dungeon") ? null : realHref(href)));
    try {
      await askWithTool("dungeon_info", { query: "Deadmines" });
      const card = within(screen.getByTestId(T.card));
      expect(card.getByText(ASK_COPY.openDungeon)).toBeTruthy();
      expect(card.queryByRole("link", { name: ASK_COPY.openDungeon })).toBeNull();
    } finally {
      jest.mocked(wowPhoneHref).mockImplementation(realHref);
    }
  });

  it("shows rares that fit a level on a map, with the Rares list", async () => {
    await askWithTool("find_rares", { level: 30 });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByText(ASK_COPY.raresHeading(30))).toBeTruthy();
    expect(within(card).getAllByTestId(T.row).length).toBeGreaterThan(0);
    expect(within(card).getByRole("link", { name: ASK_COPY.openRares })).toBeTruthy();
  });

  it("opens directions to a picked rare spot from Route there", async () => {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, DESOLACE_PLAYER);
    await askWithTool("find_rares", { level: 30 });
    const card = within(screen.getByTestId(T.card));
    expect(card.queryByRole("link", { name: /^Route there: / })).toBeNull();
    await fireEvent.press(card.getAllByTestId(T.row)[0]);
    expect(card.getByRole("link", { name: /^Route there: / })).toBeTruthy();
    await fireEvent.press(card.getByRole("link", { name: /^Route there: / }));
    expect(await screen.findByRole("header", { name: DIRECTIONS_COPY.heading })).toBeTruthy();
    expect(screen).toHaveSearchParams(expect.objectContaining({ dir: "1", to: expect.stringMatching(/^pt:/) }));
  });

  it("shows the next steps of a profession from a skill, with its guide", async () => {
    await askWithTool("profession_guide", { profession: "tailoring", skill: 150 });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByText(ASK_COPY.professionHeading("Tailoring", 150))).toBeTruthy();
    expect(within(card).getByRole("link", { name: ASK_COPY.openProfession("Tailoring") })).toBeTruthy();
  });

  it("shows the gold tips and farm spots for a level", async () => {
    await askWithTool("gold_farming", { level: 40 });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByText(ASK_COPY.goldHeading(40))).toBeTruthy();
    expect(within(card).getByText(ASK_COPY.goldTipsHeading)).toBeTruthy();
    expect(within(card).getByText(ASK_COPY.vendorNote)).toBeTruthy();
  });

  it("shows macros with Copy and Share", async () => {
    await askWithTool("find_macros", { class: "warlock" });
    const card = screen.getByTestId(T.card);
    expect(within(card).getAllByRole("button", { name: /^Copy / }).length).toBeGreaterThan(0);
    expect(within(card).getByRole("link", { name: ASK_COPY.openMacros })).toBeTruthy();
  });

  it("shows auction prices with whose house they are from and when Blizzard listed them", async () => {
    await askWithTool("auction_prices", { query: "Linen Cloth" }, { "GET /wow/prices": () => ({ status: 200, data: priceList([[2589, 1200, "Linen Cloth"]]) }) });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByText(ASK_COPY.pricesHeading("PvP · Alliance"))).toBeTruthy();
    expect(within(card).getByText(/^Prices from Blizzard \(PvP · Alliance AH, US\) · updated 3 hours ago/)).toBeTruthy();
    expect(within(card).getByRole("link", { name: ASK_COPY.openAuctionHouse })).toBeTruthy();
  });

  it("shows prices that didn't load as a plain line, with no age", async () => {
    await askWithTool("auction_prices", { query: "Linen Cloth" }, { "GET /wow/prices": () => ({ status: 502, data: null }) });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByText(ASK_COPY.pricesFailed)).toBeTruthy();
    expect(within(card).queryByText(/^Prices from Blizzard/)).toBeNull();
  });

  it("shows each ruleset up or down, and that the servers are not 'down' when Blizzard can't be reached", async () => {
    await askWithTool("server_status", {}, { "GET /wow/server-status?region=us": () => ({ status: 200, data: liveStatus(1) }) });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByText(ASK_COPY.serverStatusHeading("Americas"))).toBeTruthy();
    expect(within(card).getAllByLabelText(/, (online|offline)$/i)).toHaveLength(4);
    expect(within(card).getByRole("link", { name: ASK_COPY.openServerStatus })).toBeTruthy();
  });

  it("asks where you are when an answer needs it and none is saved, with the map's own sheet", async () => {
    await askWithTool("get_player_context", {});
    expect(screen.getByText(ASK_COPY.whereBody)).toBeTruthy();
  });

  it("says when a tool found nothing", async () => {
    await askWithTool("dungeon_info", { query: "Nowhereville" });
    expect(screen.getByText(ASK_COPY.noResults("Nowhereville"))).toBeTruthy();
  });
});

describe("pointing to other pages", () => {
  it("links the pages an answer mentions that the app has, and names the ones it doesn't", async () => {
    const realHref = jest.requireActual<{ wowPhoneHref: typeof wowPhoneHref }>("../src/utils/wowPhoneHref").wowPhoneHref;
    jest.mocked(wowPhoneHref).mockImplementation((href) => (href === "/wow-forever/raid-prep" ? null : realHref(href)));
    try {
      serve({ [TURN]: scriptedRelay(textReply("See the Professions page and Raid prep for attunement.")).route });
      await open();
      await ask();
      const links = await screen.findByTestId(T.seeAlso);
      expect(within(links).getByRole("link", { name: "Professions" })).toBeTruthy();
      expect(within(links).getByText("Raid preparation")).toBeTruthy();
      expect(within(links).queryByRole("link", { name: "Raid preparation" })).toBeNull();
    } finally {
      jest.mocked(wowPhoneHref).mockImplementation(realHref);
    }
  });

  it("links Raid preparation now the app has it", async () => {
    serve({ [TURN]: scriptedRelay(textReply("Raid prep covers attunement.")).route });
    await open();
    await ask();
    await fireEvent.press(within(await screen.findByTestId(T.seeAlso)).getByRole("link", { name: "Raid preparation" }));
    expect(screen).toHavePathname("/wow-forever/raid-prep");
  });
});

describe("where you are", () => {
  it("opens the World Map's own sheet from the row under the intro", async () => {
    serve({});
    await open();
    await fireEvent.press(screen.getByTestId("wow-map-where"));
    expect(await screen.findByTestId("wow-map-where-sheet", HIDDEN)).toBeTruthy();
  });
});

describe("an answer read out once", () => {
  const readOutCount = (text: string) => announceQueued.mock.calls.filter(([said]) => said === text).length;

  it("does not read the earlier answer out again when the next question is cancelled", async () => {
    const first = scriptedRelay(textReply("Answer A."));
    const second = heldRelay(textReply("Answer B."));
    let calls = 0;
    serve({ [TURN]: (body) => (++calls === 1 ? first.route(body, {}) : second.route(body)) });
    await open();
    await ask();
    await screen.findByText("Answer A.");
    expect(readOutCount("Answer A.")).toBe(1);
    await passChallenge("token-2");
    await typeQuestion("a second question");
    await send();
    await fireEvent.press(screen.getByTestId(T.cancel));
    await settle();
    expect(screen.getByText("Answer A.")).toBeTruthy();
    expect(readOutCount("Answer A.")).toBe(1);
  });

  it("does not read the earlier answer out again when the next question fails", async () => {
    let calls = 0;
    serve({ [TURN]: () => (++calls === 1 ? textReply("Answer A.") : failureReply(500, "chat_failed")) });
    await open();
    await ask();
    await screen.findByText("Answer A.");
    await passChallenge("token-2");
    await typeQuestion("a second question");
    await send();
    await screen.findByText(ASK_COPY.failure.failed);
    expect(readOutCount("Answer A.")).toBe(1);
  });

  it("reads out the first answer of a new chat, even when it sits where the old chat's answer did", async () => {
    let calls = 0;
    serve({ [TURN]: () => (++calls === 1 ? textReply("Answer A.") : textReply("Answer C.")) });
    await open();
    await ask();
    await screen.findByText("Answer A.");
    await fireEvent.press(screen.getByRole("button", { name: ASK_COPY.newChat }));
    await passChallenge("token-2");
    await typeQuestion("a new chat question");
    await send();
    await screen.findByText("Answer C.");
    expect(readOutCount("Answer C.")).toBe(1);
  });

  it("reads out the answer to a question asked again after a cancel", async () => {
    let calls = 0;
    serve({ [TURN]: () => (++calls === 1 ? textReply("Answer A.") : textReply("Answer B.")) });
    await open();
    await ask();
    await screen.findByText("Answer A.");
    await passChallenge("token-2");
    await typeQuestion("a second question");
    await send();
    await screen.findByText("Answer B.");
    expect(readOutCount("Answer B.")).toBe(1);
    expect(readOutCount("Answer A.")).toBe(1);
  });
});

describe("when the server asks for a wait", () => {
  it("holds back the composer, the examples and Try again until the Retry-After is over", async () => {
    const relay = scriptedRelay({ ...failureReply(429, "rate_limited"), headers: { "retry-after": "5" } }, textReply("Back."));
    serve({ [TURN]: relay.route });
    await open();
    await ask();
    await screen.findByText(ASK_COPY.failure.rateLimited);
    await typeQuestion("another question");
    const sendButton = screen.getByTestId(T.send);
    expect(sendButton.props.accessibilityState.disabled).toBe(true);
    expect(sendButton.props.accessibilityHint).toBe(ASK_MESSAGES.sendBlocked);
    await send();
    for (const example of screen.getAllByTestId(T.example)) expect(example.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getAllByTestId(T.example)[0]);
    expect(relay.bodies).toHaveLength(1);
    await act(async () => jest.advanceTimersByTimeAsync(5000));
    expect(screen.getByTestId(T.send).props.accessibilityState.disabled).toBe(false);
    await passChallenge("token-2");
    await send();
    expect(await screen.findByText("Back.")).toBeTruthy();
    expect(relay.bodies).toHaveLength(2);
  });

  it("holds every question back after the daily limit, with nothing to press", async () => {
    const relay = scriptedRelay(failureReply(429, ASK_ERROR_DETAIL.dailyLimit));
    serve({ [TURN]: relay.route });
    await open();
    await ask();
    await screen.findByText(ASK_COPY.failure.dailyLimit);
    await typeQuestion("one more");
    expect(screen.getByTestId(T.send).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getAllByTestId(T.example)[0]);
    await send();
    expect(relay.bodies).toHaveLength(1);
  });

  it("does not hold questions back for a failure that asked for no wait", async () => {
    const relay = scriptedRelay(failureReply(500, "chat_failed"), textReply("Fine."));
    serve({ [TURN]: relay.route });
    await open();
    await ask();
    await screen.findByText(ASK_COPY.failure.failed);
    await passChallenge("token-2");
    await typeQuestion("again");
    await send();
    expect(await screen.findByText("Fine.")).toBeTruthy();
  });
});

describe("the human check", () => {
  const tokensSent = (sent: ReturnType<typeof serve>) => sent.filter((request) => request.route === TURN).map((request) => request.turnstileToken);

  it("gives every new question, and every Try again, a fresh token that is never reused", async () => {
    const relay = scriptedRelay(textReply("One."), failureReply(500, "chat_failed"), textReply("Three."));
    const sent = serve({ [TURN]: relay.route });
    await open();
    await ask();
    await screen.findByText("One.");
    await passChallenge("token-2");
    await typeQuestion("second");
    await send();
    await screen.findByText(ASK_COPY.failure.failed);
    await passChallenge("token-3");
    await fireEvent.press(screen.getByRole("button", { name: ASK_COPY.retry }));
    await screen.findByText("Three.");
    expect(tokensSent(sent)).toEqual(["token-1", "token-2", "token-3"]);
  });

  it("says it is checking when Send is tapped before the check passes, sends once when the token comes, and Cancel works meanwhile", async () => {
    const relay = scriptedRelay(textReply("Checked."));
    const sent = serve({ [TURN]: relay.route });
    await open();
    await dataReady();
    await typeQuestion();
    await send();
    expect(screen.getByText(ASK_COPY.checking)).toBeTruthy();
    expect(screen.getByTestId(T.send).props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    await fireEvent.press(screen.getByTestId(T.cancel));
    await settle();
    expect(screen.getByTestId(T.input).props.value).toBe(QUESTION);
    expect(screen.queryByText(ASK_COPY.checking)).toBeNull();
    await send();
    expect(screen.getByText(ASK_COPY.checking)).toBeTruthy();
    expect(sent.filter((request) => request.route === TURN)).toHaveLength(0);
    await passChallenge("token-late");
    expect(await screen.findByText("Checked.")).toBeTruthy();
    expect(tokensSent(sent)).toEqual(["token-late"]);
  });

  it("fails the question, with Try again, when the check takes too long, and asks the check again", async () => {
    const relay = scriptedRelay(textReply("Finally."));
    const sent = serve({ [TURN]: relay.route });
    await open();
    await dataReady();
    await typeQuestion();
    await send();
    await act(async () => jest.advanceTimersByTimeAsync(ASK_LIMITS.humanCheckWaitMs));
    expect(await screen.findByText(ASK_COPY.failure.humanCheck)).toBeTruthy();
    expect(screen.queryByText(ASK_COPY.checking)).toBeNull();
    expect(sent.filter((request) => request.route === TURN)).toHaveLength(0);
    await passChallenge("token-again");
    await fireEvent.press(screen.getByRole("button", { name: ASK_COPY.retry }));
    expect(await screen.findByText("Finally.")).toBeTruthy();
    expect(tokensSent(sent)).toEqual(["token-again"]);
  });
});

describe("leaving the screen", () => {
  it("aborts a question still being answered, and the answer never lands", async () => {
    const relay = heldRelay(textReply("Too late."));
    serve({ [TURN]: relay.route });
    await open();
    await ask();
    expect(screen.getByTestId(T.progress)).toBeTruthy();
    await act(async () => router.back());
    await relay.release();
    await act(async () => router.push(PAGE));
    await screen.findByTestId(T.empty, HIDDEN);
    expect(screen.queryByText("Too late.")).toBeNull();
  });
});

describe("the map picture", () => {
  async function askForNpcs() {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, DESOLACE_PLAYER);
    serve({ [TURN]: scriptedRelay(toolReply("search_npcs", { query: "warlock trainer" }), textReply("Found them.")).route });
    await open();
    await ask();
    await screen.findByText("Found them.");
  }

  it("says when it didn't load and tries again in place", async () => {
    await askForNpcs();
    const card = within(screen.getByTestId(T.card));
    await fireEvent(card.getByTestId(T.mapImage, HIDDEN), "error", { nativeEvent: { error: "offline" } });
    expect(card.getByText(ASK_MESSAGES.mapFailed)).toBeTruthy();
    expect(card.queryByTestId(T.mapImage, HIDDEN)).toBeNull();
    await fireEvent.press(card.getByRole("button", { name: ASK_MESSAGES.mapRetry }));
    expect(card.queryByText(ASK_MESSAGES.mapFailed)).toBeNull();
    expect(card.getByTestId(T.mapImage, HIDDEN)).toBeTruthy();
  });
});

describe("the server status card when Blizzard can't be reached", () => {
  it("says so and shows no ruleset as down", async () => {
    serve({ [TURN]: scriptedRelay(toolReply("server_status", {}), textReply("Checked.")).route, "GET /wow/server-status?region=us": () => ({ status: 502, data: null }) });
    await open();
    await ask();
    await screen.findByText("Checked.");
    const card = within(screen.getByTestId(T.card));
    expect(card.getByText(SERVER_STATUS_COPY.unreachable)).toBeTruthy();
    expect(card.queryAllByLabelText(/, (online|offline)$/i)).toHaveLength(0);
  });
});
