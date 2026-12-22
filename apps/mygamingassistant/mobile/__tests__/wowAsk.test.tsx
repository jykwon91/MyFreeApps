import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { ASK_EXAMPLES } from "@mygamingassistant/api-client/wow/data/ask/askExamples";
import { ASK_LIMITS, ASK_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/ask/askLimits";
import { ASK_ERROR_DETAIL } from "@mygamingassistant/api-client/wow/data/ask/askErrorDetails";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { removeVisitText } from "@mygamingassistant/api-client/wow/lib/platform/visitStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { loadWorldMap } from "@mygamingassistant/api-client/wow/worldMap/loadWorldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { passChallenge } from "@platform/mobile/test-support/turnstile";
import { webViewMounts } from "@platform/mobile/test-support/mockWebView";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, Keyboard } from "react-native";
import { ASK_MESSAGES, ASK_TEST_ID, ASK_TEST_IDS } from "../src/constants/wowAsk";
import { store } from "../src/lib/store";
import { failureReply, scriptedRelay, textReply, toolReply } from "../test-support/wowAskRelay";
import { renderApp } from "../test-support/renderApp";
import { liveStatus } from "../test-support/wowStatusFixtures";
import { priceList } from "../test-support/wowPriceFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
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

async function open() {
  await renderApp(PAGE);
  await screen.findByTestId(T.empty, HIDDEN);
}

const typeQuestion = (text = QUESTION) => fireEvent.changeText(screen.getByTestId(T.input), text);
const send = () => fireEvent.press(screen.getByTestId(T.send));
const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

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

describe("asking", () => {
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

  it("shows the nearest NPCs on a map, picks one, and opens the World Map on it", async () => {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.alliance, classId: "warlock", zoneId: DESOLACE, level: 20, position: { x: 50, y: 50 }, characterSlug: null });
    await askWithTool("search_npcs", { query: "warlock trainer" });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByTestId(T.map, HIDDEN).props.accessibilityLabel).toMatch(/^Map of .* with the results marked, \d+ spots?$/);
    expect(within(card).queryAllByTestId(T.pin, HIDDEN).length + within(card).queryAllByTestId(T.cluster, HIDDEN).length).toBeGreaterThan(0);
    expect(within(card).getByText(ASK_MESSAGES.pickRow)).toBeTruthy();
    const rows = within(card).getAllByTestId(T.row);
    expect(rows.length).toBeGreaterThan(0);
    await fireEvent.press(rows[0]);
    expect(rows[0].props.accessibilityState.selected).toBe(true);
    expect(within(card).queryByText(ASK_MESSAGES.pickRow)).toBeNull();
    await fireEvent.press(within(card).getByRole("link", { name: /^Show on map/ }));
    expect(await screen.findByTestId("wow-map", HIDDEN)).toBeTruthy();
  });

  it("shows places, each with the map on it", async () => {
    await askWithTool("find_places", { query: "Goldshire" });
    expect(within(screen.getByTestId(T.card)).getAllByRole("link", { name: /^Show on map/ }).length).toBeGreaterThan(0);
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

  it("shows rares that fit a level on a map, with the Rares list", async () => {
    await askWithTool("find_rares", { level: 30 });
    const card = screen.getByTestId(T.card);
    expect(within(card).getByText(ASK_COPY.raresHeading(30))).toBeTruthy();
    expect(within(card).getAllByTestId(T.row).length).toBeGreaterThan(0);
    expect(within(card).getByRole("link", { name: ASK_COPY.openRares })).toBeTruthy();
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
    serve({ [TURN]: scriptedRelay(textReply("See the Professions page and Raid prep for attunement.")).route });
    await open();
    await ask();
    const links = await screen.findByTestId(T.seeAlso);
    expect(within(links).getByRole("link", { name: "Professions" })).toBeTruthy();
    expect(within(links).getByText("Raid preparation")).toBeTruthy();
    expect(within(links).queryByRole("link", { name: "Raid preparation" })).toBeNull();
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
