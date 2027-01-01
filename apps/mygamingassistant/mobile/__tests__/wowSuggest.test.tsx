import { BOARD_PAGE_SIZE, BOARD_SKELETON_CARDS } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestBoard";
import { SUBMIT_PROBLEM_HEADING, SUGGESTION_MAX_LENGTH, SUGGEST_COPY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { MY_IDEAS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestStorageKeys";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { PLAYER_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { playersAskedLabel, storySentence } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestFormat";
import { writeSuggestionDraft } from "@mygamingassistant/api-client/wow/lib/featureRequests/suggestionDraft";
import { featureRequestListQuery } from "@mygamingassistant/api-client/wow/lib/featureRequests/boardParams";
import { writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { FeatureRequestListArgs } from "@mygamingassistant/api-client/wow/types/featureRequests/featureRequestListArgs";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";
import { baseApi } from "@platform/core/store/baseApi";
import { webViewMounts } from "@platform/mobile/test-support/mockWebView";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { passChallenge } from "@platform/mobile/test-support/turnstile";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { AccessibilityInfo, TextInput } from "react-native";
import { SUGGEST_TEST_ID, SUGGEST_TEST_IDS } from "../src/constants/wowSuggest";
import { store } from "../src/lib/store";
import { renderApp } from "../test-support/renderApp";
import { STORY_IDS, VOTER_ID, boardPage, boardStory, duplicateVerdict, newVerdict } from "../test-support/wowSuggestFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);
jest.mock("expo-file-system", () => jest.requireActual("@platform/mobile/test-support/fakeFileSystem"));
jest.mock("expo-crypto", () => ({ randomUUID: () => "33333333-3333-4333-8333-333333333333" }));

const PAGE = "/wow-forever/suggest";
const SUBMIT = "POST /wow/feature-requests";
const IDEA = "Show me the best place to level Tailoring from 150 to 225.";
const OPEN: FeatureRequestListArgs = { statuses: ["open", "planned", "in_progress"], area: null, sort: "top", clientId: VOTER_ID };
const board = (args: Partial<FeatureRequestListArgs> = {}, offset = 0) => `GET /wow/feature-requests?${featureRequestListQuery({ ...OPEN, ...args }, offset, BOARD_PAGE_SIZE)}`;
const vote = (id: string, method: "POST" | "DELETE" = "POST") => `${method} /wow/feature-requests/${id}/vote`;
const HIDDEN = { includeHiddenElements: true };

async function open(path = PAGE) {
  await renderApp(path);
  await screen.findByTestId(SUGGEST_TEST_ID, HIDDEN);
}

/** The person passes the human check, then taps Send with `text` in the box. */
async function writeAndSend(text = IDEA) {
  await passChallenge("token-1");
  await fireEvent.changeText(screen.getByTestId(SUGGEST_TEST_IDS.idea), text);
  await fireEvent.press(screen.getByRole("button", { name: SUGGEST_COPY.submit }));
}

beforeEach(() => {
  getWowPlatform().storage.remove(PLAYER_SETTINGS_STORAGE_KEY);
  writeSuggestionDraft("");
  getWowPlatform().storage.remove(MY_IDEAS_STORAGE_KEY);
  store.dispatch(baseApi.util.resetApiState());
  webViewMounts.count = 0;
});

describe("opening Suggest a feature", () => {
  it("is in the WoW menu with its line, and Back from it returns there", async () => {
    serve({ [board()]: () => ({ status: 200, data: boardPage([]) }) });
    await renderApp("/wow-forever");
    await fireEvent.press(await screen.findByRole("button", { name: /^Suggest a feature, Tell me what's missing/ }));
    expect(await screen.findByTestId(SUGGEST_TEST_ID, HIDDEN)).toBeTruthy();
    await act(async () => router.back());
    expect(screen.getByTestId("wow-menu")).toBeTruthy();
  });
});

describe("the board", () => {
  it("shows the loading outline while the board comes, then a card with the website's words", async () => {
    let answer: (value: unknown) => void = () => undefined;
    const story = boardStory({ operator_note: null });
    serve({ [board()]: () => new Promise((resolve) => (answer = resolve)).then(() => ({ status: 200, data: boardPage([story]) })) });
    await open();
    expect(screen.getAllByTestId(SUGGEST_TEST_IDS.skeletonCard, HIDDEN)).toHaveLength(BOARD_SKELETON_CARDS);
    await act(async () => answer(undefined));
    expect(await screen.findByText(story.title)).toBeTruthy();
    expect(screen.queryByTestId(SUGGEST_TEST_IDS.skeletonCard)).toBeNull();
    expect(screen.getByText(storySentence(story))).toBeTruthy();
    expect(screen.getByText("1 idea")).toBeTruthy();
    expect(screen.getByText(playersAskedLabel(3))).toBeTruthy();
    expect(screen.getByLabelText("Status: Open")).toBeTruthy();
    expect(screen.getByLabelText("Area: Professions · Alchemy")).toBeTruthy();
  });

  it("folds a card's criteria and follow-ups behind Show more", async () => {
    serve({ [board()]: () => ({ status: 200, data: boardPage([boardStory()]) }) });
    await open();
    expect(screen.queryByText("• Shows each recipe")).toBeNull();
    await fireEvent.press(await screen.findByRole("button", { name: SUGGEST_UI.showMore }));
    expect(screen.getByText("• Shows each recipe")).toBeTruthy();
    expect(screen.getByText("• Cross-check with the auction house")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.showLess }));
    expect(screen.queryByText("• Shows each recipe")).toBeNull();
  });

  it("says why a story won't be built, and links a shipped one only where the app has the page", async () => {
    serve({
      [board({ statuses: [] })]: () => ({
        status: 200,
        data: boardPage([
          boardStory({ id: STORY_IDS.declined, title: "Add a raid timer", status: "not_planned", operator_note: "Needs data Forever hides." }),
          boardStory({ id: STORY_IDS.gold, title: "Gold plan", status: "shipped", shipped_path: "/wow-forever/gold" }),
          boardStory({ id: STORY_IDS.shippedMap, title: "Shared map views", status: "shipped", shipped_path: "/wow-forever/map#view=2a" }),
        ]),
      }),
    });
    await open(`${PAGE}?status=all`);
    expect(await screen.findByText(/^Why not: Needs data Forever hides\.$/)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: SUGGEST_UI.shippedLink })).toHaveLength(1);
    // A shipped or declined story shows its count, and no "Me too".
    expect(screen.queryByTestId(SUGGEST_TEST_IDS.meToo)).toBeNull();
  });

  it("filters by status, area and sort, and Clear filters goes back to the open ideas in every area", async () => {
    const sent = serve({
      [board()]: () => ({ status: 200, data: boardPage([boardStory()]) }),
      [board({ statuses: ["shipped"] })]: () => ({ status: 200, data: boardPage([boardStory({ title: "Shipped one", status: "shipped" })]) }),
      [board({ statuses: ["shipped"], sort: "new" })]: () => ({ status: 200, data: boardPage([boardStory({ title: "Newest shipped", status: "shipped" })]) }),
      [board({ statuses: ["shipped"], sort: "new", area: "professions" })]: () => ({ status: 200, data: boardPage([]) }),
      // Clear filters puts back the status and every area; the sort stays.
      [board({ sort: "new" })]: () => ({ status: 200, data: boardPage([boardStory()]) }),
    });
    await open();
    const filters = await screen.findByTestId(SUGGEST_TEST_IDS.filters);
    await fireEvent.press(within(filters).getByRole("button", { name: /^Status/ }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Shipped" }));
    expect(await screen.findByText("Shipped one")).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId(SUGGEST_TEST_IDS.filters)).getByRole("radio", { name: "Newest" }));
    expect(await screen.findByText("Newest shipped")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: /^Area/ }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Professions" }));
    expect(await screen.findByText(SUGGEST_UI.noMatches)).toBeTruthy();
    expect(sent.map((request) => request.route)).toContain(board({ statuses: ["shipped"], sort: "new", area: "professions" }));
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.clearFilters }));
    expect(await screen.findByText("Alchemy leveling route")).toBeTruthy();
  });

  it("says so on an empty board, with a way to write the first idea", async () => {
    serve({ [board()]: () => ({ status: 200, data: boardPage([]) }) });
    await open();
    expect(await screen.findByText(SUGGEST_UI.nothingYet)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.writeIdea }));
    expect(screen.getByTestId(SUGGEST_TEST_IDS.idea).props.value).toBe("");
  });

  it("when it can't load, says so where the cards would be and tries again in place", async () => {
    let up = false;
    serve({ [board()]: () => (up ? { status: 200, data: boardPage([boardStory()]) } : { status: 500, data: { detail: "down" } }) });
    await open();
    expect(await screen.findByText(SUGGEST_COPY.boardError)).toBeTruthy();
    // The form works whether or not the board does.
    expect(screen.getByTestId(SUGGEST_TEST_IDS.idea)).toBeTruthy();
    up = true;
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.retry }));
    expect(await screen.findByText("Alchemy leveling route")).toBeTruthy();
    expect(screen.queryByText(SUGGEST_COPY.boardError)).toBeNull();
  });

  it("keeps the filters when a filter's answer fails, so the person can change it back", async () => {
    serve({
      [board()]: () => ({ status: 200, data: boardPage([boardStory()]) }),
      [board({ statuses: ["shipped"] })]: () => ({ status: 500, data: { detail: "down" } }),
    });
    await open();
    await screen.findByText("Alchemy leveling route");
    await fireEvent.press(within(screen.getByTestId(SUGGEST_TEST_IDS.filters)).getByRole("button", { name: /^Status/ }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Shipped" }));
    expect(await screen.findByText(SUGGEST_COPY.boardError)).toBeTruthy();
    await fireEvent.press(within(screen.getByTestId(SUGGEST_TEST_IDS.filters)).getByRole("button", { name: /^Status/ }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Open" }));
    expect(await screen.findByText("Alchemy leveling route")).toBeTruthy();
  });

  it("loads the next page under Show more, and keeps the first cards where they were", async () => {
    const first = Array.from({ length: BOARD_PAGE_SIZE }, (_, index) => boardStory({ id: `aaaaaaaa-aaaa-4aaa-8aaa-${String(index).padStart(12, "0")}`, title: `Idea ${index}`, acceptance_criteria: [], follow_ups: [] }));
    serve({
      [board()]: () => ({ status: 200, data: boardPage(first, { next_offset: BOARD_PAGE_SIZE, total: BOARD_PAGE_SIZE + 1 }) }),
      [board({}, BOARD_PAGE_SIZE)]: () => ({ status: 200, data: boardPage([boardStory({ id: STORY_IDS.gold, title: "Last idea", acceptance_criteria: [], follow_ups: [] })], { total: BOARD_PAGE_SIZE + 1 }) }),
    });
    await open();
    await screen.findByText("Idea 0");
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.showMore }));
    expect(await screen.findByText("Last idea")).toBeTruthy();
    expect(screen.getByText("Idea 0")).toBeTruthy();
  });

  it("draws a card's repeated lines and a board of ideas with no key warnings", async () => {
    serve({ [board()]: () => ({ status: 200, data: boardPage([boardStory({ acceptance_criteria: ["Same line", "Same line"] }), boardStory({ id: STORY_IDS.gold, title: "Second" })]) }) });
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    await open();
    await fireEvent.press((await screen.findAllByRole("button", { name: SUGGEST_UI.showMore }))[0]);
    expect(screen.getAllByText("• Same line")).toHaveLength(2);
    expect(error.mock.calls.filter(([message]) => String(message).includes("same key"))).toEqual([]);
    error.mockRestore();
  });
});

describe("Me too", () => {
  it("moves the count at the tap, keeps it when saved, and takes it back on the next tap", async () => {
    const sent = serve({
      [board()]: () => ({ status: 200, data: boardPage([boardStory()]) }),
      [vote(STORY_IDS.alchemy)]: () => ({ status: 200, data: { voted: true, vote_count: 4 } }),
      [vote(STORY_IDS.alchemy, "DELETE")]: () => ({ status: 200, data: { voted: false, vote_count: 3 } }),
    });
    await open();
    await fireEvent.press(await screen.findByRole("button", { name: `Me too, ${playersAskedLabel(3)}, Alchemy leveling route` }));
    expect(await screen.findByText(playersAskedLabel(4))).toBeTruthy();
    expect(screen.getByRole("button", { name: `Me too, ${playersAskedLabel(4)}, Alchemy leveling route` }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText(SUGGEST_UI.youAskedToo)).toBeTruthy();
    expect(sent.find((request) => request.route === vote(STORY_IDS.alchemy))?.body).toEqual({ client_id: VOTER_ID });
    await fireEvent.press(screen.getByRole("button", { name: /^Me too, 4 players asked/ }));
    expect(await screen.findByText(playersAskedLabel(3))).toBeTruthy();
    expect(screen.getByText(SUGGEST_UI.meToo)).toBeTruthy();
  });

  it("puts the count back and says so when the vote isn't saved", async () => {
    serve({
      [board()]: () => ({ status: 200, data: boardPage([boardStory()]) }),
      [vote(STORY_IDS.alchemy)]: () => ({ status: 500, data: { detail: "down" } }),
    });
    await open();
    await fireEvent.press(await screen.findByRole("button", { name: /^Me too, 3 players asked/ }));
    expect(await screen.findByText(SUGGEST_COPY.voteFailed)).toBeTruthy();
    expect(screen.getByText(playersAskedLabel(3))).toBeTruthy();
  });

  it("shows the vote this phone already made", async () => {
    serve({ [board()]: () => ({ status: 200, data: boardPage([boardStory()], { voted_story_ids: [STORY_IDS.alchemy] }) }) });
    await open();
    expect(await screen.findByText(SUGGEST_UI.youAskedToo)).toBeTruthy();
  });
});

describe("sending an idea", () => {
  const quietBoard = () => ({ [board()]: () => ({ status: 200, data: boardPage([boardStory()]) }) });

  it("shows how many characters are used out of the limit from the start, and the idea stays within it", async () => {
    serve(quietBoard());
    await open();
    expect(screen.getByText(`0 / ${SUGGESTION_MAX_LENGTH}`, HIDDEN)).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId(SUGGEST_TEST_IDS.idea), IDEA);
    expect(screen.getByText(`${IDEA.length} / ${SUGGESTION_MAX_LENGTH}`, HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(SUGGEST_TEST_IDS.idea).props.maxLength).toBe(SUGGESTION_MAX_LENGTH);
  });

  it("keeps Send waiting on the human check, then sends the idea with its token and the phone's anonymous id", async () => {
    const sent = serve({ ...quietBoard(), [SUBMIT]: () => ({ status: 200, data: newVerdict() }) });
    await open();
    const send = screen.getByTestId(SUGGEST_TEST_IDS.send);
    expect(within(send).getByText(SUGGEST_COPY.waitingForCheck)).toBeTruthy();
    expect(send.props.accessibilityState).toMatchObject({ disabled: true });
    await writeAndSend();
    const request = sent.find((each) => each.route === SUBMIT);
    expect(request?.body).toEqual({ text: IDEA, client_id: VOTER_ID });
    expect(request?.turnstileToken).toBe("token-1");
  });

  it("shows the spinner and 'Reading your idea…' the moment it is tapped, and takes no second tap", async () => {
    let answer: (value: unknown) => void = () => undefined;
    const sent = serve({ ...quietBoard(), [SUBMIT]: () => new Promise((resolve) => (answer = resolve)).then(() => ({ status: 200, data: newVerdict() })) });
    await open();
    await writeAndSend();
    const send = screen.getByTestId(SUGGEST_TEST_IDS.send);
    expect(within(send).getByText(SUGGEST_COPY.submitting)).toBeTruthy();
    expect(within(send).getByTestId("loading-button-spinner")).toBeTruthy();
    expect(send.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    expect(screen.getByTestId(SUGGEST_TEST_IDS.idea).props.editable).toBe(false);
    await fireEvent.press(send);
    await act(async () => answer(undefined));
    expect(sent.filter((each) => each.route === SUBMIT)).toHaveLength(1);
  });

  it("answers a new idea with how it was understood, a thank-you, and the idea waiting for review", async () => {
    serve({ ...quietBoard(), [SUBMIT]: () => ({ status: 200, data: newVerdict() }) });
    await open();
    await writeAndSend();
    expect(await screen.findByText(SUGGEST_COPY.newHeading)).toBeTruthy();
    expect(screen.getByText(SUGGEST_COPY.newThanksToast)).toBeTruthy();
    expect(screen.getByText("Tailoring route")).toBeTruthy();
    // The new story's criteria are open straight away.
    expect(screen.getByText("• Shows each recipe")).toBeTruthy();
    expect(within(screen.getByTestId(SUGGEST_TEST_IDS.pending)).getByText("• Tailoring route")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.looksRight }));
    expect(screen.getByTestId(SUGGEST_TEST_IDS.idea).props.value).toBe("");
  });

  it("goes back to the same text from 'That's not what I meant', saying what to add", async () => {
    serve({ ...quietBoard(), [SUBMIT]: () => ({ status: 200, data: newVerdict() }) });
    await open();
    await writeAndSend();
    await fireEvent.press(await screen.findByRole("button", { name: SUGGEST_UI.notWhatIMeant }));
    expect(screen.getByText(SUGGEST_COPY.wrongHint)).toBeTruthy();
    expect(screen.getByTestId(SUGGEST_TEST_IDS.idea).props.value).toBe(IDEA);
  });

  it("tells a duplicate it counted, with the existing story and what the idea added; View on board marks the card", async () => {
    serve({ ...quietBoard(), [SUBMIT]: () => ({ status: 200, data: duplicateVerdict() }) });
    await open();
    await writeAndSend();
    expect(await screen.findByText(SUGGEST_COPY.duplicateHeading)).toBeTruthy();
    expect(screen.getByText(/^I also noted: Wants herbs priced too\.$/)).toBeTruthy();
    expect(screen.getByText(playersAskedLabel(4))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.viewOnBoard }));
    expect(router.canGoBack()).toBe(true);
  });

  it("says it already had this phone's vote when a duplicate did not count", async () => {
    serve({ ...quietBoard(), [SUBMIT]: () => ({ status: 200, data: duplicateVerdict(false) }) });
    await open();
    await writeAndSend();
    expect(await screen.findByText(SUGGEST_COPY.duplicateNoVoteHeading)).toBeTruthy();
  });

  it("asks one clarifying question, then sends the answer linked to the first send, or skips it", async () => {
    let calls = 0;
    const sent = serve({
      ...quietBoard(),
      [SUBMIT]: () => {
        calls += 1;
        return calls === 1 ? { status: 200, data: { verdict: "needs_clarification", submission_id: STORY_IDS.submission, question: "Which profession?" } } : { status: 200, data: newVerdict() };
      },
    });
    await open();
    await writeAndSend();
    expect(await screen.findByText(SUGGEST_COPY.clarifyHeading)).toBeTruthy();
    expect(screen.getByText("Which profession?", HIDDEN)).toBeTruthy();
    // Nothing to send until something is typed; the answer has its own count.
    expect(screen.getByText("0 / 500", HIDDEN)).toBeTruthy();
    expect(screen.getByTestId(SUGGEST_TEST_IDS.send).props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.changeText(screen.getByTestId(SUGGEST_TEST_IDS.clarifyAnswer), " Tailoring ");
    await passChallenge("token-2");
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.send }));
    expect(await screen.findByText(SUGGEST_COPY.newHeading)).toBeTruthy();
    const answer = sent.filter((each) => each.route === SUBMIT)[1];
    expect(answer.body).toMatchObject({ parent_submission_id: STORY_IDS.submission, clarification_answer: "Tailoring" });
    expect(answer.turnstileToken).toBe("token-2");
  });

  it("keeps a question in place when Write an idea is tapped, and focuses its answer box", async () => {
    serve({
      [board({ statuses: ["open", "planned", "in_progress"] })]: () => ({ status: 200, data: boardPage([]) }),
      [SUBMIT]: () => ({ status: 200, data: { verdict: "needs_clarification", submission_id: STORY_IDS.submission, question: "Which profession?" } }),
    });
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");
    const focus = jest.spyOn(TextInput.prototype, "focus");
    await open();
    await writeAndSend();
    expect(await screen.findByText(SUGGEST_COPY.clarifyHeading)).toBeTruthy();
    expect(announce).toHaveBeenCalledWith(SUGGEST_COPY.clarifyHeading, expect.anything());
    await fireEvent.press(await screen.findByRole("button", { name: SUGGEST_UI.writeIdea }));
    await waitFor(() => expect(focus).toHaveBeenCalled());
    expect(screen.getByText("Which profession?", HIDDEN)).toBeTruthy();
    expect(screen.queryByText(SUGGEST_COPY.newHeading)).toBeNull();
  });

  it("asks for a fresh human check after every send, since a token works once", async () => {
    serve({ ...quietBoard(), [SUBMIT]: () => ({ status: 503, data: { detail: "feature_requests_unavailable" } }) });
    await open();
    expect(webViewMounts.count).toBe(1);
    await writeAndSend();
    await screen.findByText(new RegExp(SUBMIT_PROBLEM_HEADING.unavailable));
    expect(webViewMounts.count).toBe(2);
    expect(within(screen.getByTestId(SUGGEST_TEST_IDS.send)).getByText(SUGGEST_COPY.waitingForCheck)).toBeTruthy();
  });

  it.each([
    [503, "unavailable", SUBMIT_PROBLEM_HEADING.unavailable],
    [429, "rate_limited", SUBMIT_PROBLEM_HEADING.rate_limited],
    [500, "server", SUBMIT_PROBLEM_HEADING.server],
  ])("shows a %s as its own notice, keeps the text, and lets the person try again", async (status, _kind, heading) => {
    serve({ ...quietBoard(), [SUBMIT]: () => ({ status, data: { detail: "no" } }) });
    await open();
    await writeAndSend();
    expect(await screen.findByText(new RegExp(heading))).toBeTruthy();
    expect(screen.getByTestId(SUGGEST_TEST_IDS.idea).props.value).toBe(IDEA);
  });

  it("shows Retry disabled while the fresh check is pending, and enables it once the check passes", async () => {
    serve({ ...quietBoard(), [SUBMIT]: () => ({ status: 500, data: { detail: "no" } }) });
    await open();
    await writeAndSend();
    const retry = await screen.findByRole("button", { name: SUGGEST_UI.retry });
    expect(retry.props.accessibilityState).toMatchObject({ disabled: true });
    expect(retry.props.accessibilityHint).toBe(SUGGEST_COPY.waitingForCheck);
    await passChallenge("token-2");
    expect(screen.getByRole("button", { name: SUGGEST_UI.retry }).props.accessibilityState).toMatchObject({ disabled: false });
  });

  it("offers Retry for a server problem, with a fresh check", async () => {
    let calls = 0;
    serve({ ...quietBoard(), [SUBMIT]: () => (++calls === 1 ? { status: 500, data: { detail: "no" } } : { status: 200, data: newVerdict() }) });
    await open();
    await writeAndSend();
    await screen.findByText(new RegExp(SUBMIT_PROBLEM_HEADING.server));
    await passChallenge("token-2");
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.retry }));
    expect(await screen.findByText(SUGGEST_COPY.newHeading)).toBeTruthy();
  });

  it("puts a rejected idea's reason above the button with a way back into the box", async () => {
    serve({ ...quietBoard(), [SUBMIT]: () => ({ status: 200, data: { verdict: "rejected" } }) });
    await open();
    await writeAndSend();
    expect(await screen.findByText(new RegExp(SUBMIT_PROBLEM_HEADING.rejected))).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.editAndTryAgain }));
    expect(screen.getByTestId(SUGGEST_TEST_IDS.idea).props.value).toBe(IDEA);
  });

  it("puts 'a little more, please' under the box, not in a banner, when the idea is too short", async () => {
    serve(quietBoard());
    await open();
    await writeAndSend("Too short");
    expect(await screen.findByText("Add a few more words so I can understand it.")).toBeTruthy();
    expect(screen.queryByTestId(SUGGEST_TEST_IDS.problem)).toBeNull();
  });

  it("keeps the draft for the visit, so leaving the screen and coming back doesn't lose it", async () => {
    serve(quietBoard());
    await open();
    await fireEvent.changeText(screen.getByTestId(SUGGEST_TEST_IDS.idea), IDEA);
    await act(async () => router.back());
    await act(async () => router.push(PAGE));
    expect((await screen.findByTestId(SUGGEST_TEST_IDS.idea)).props.value).toBe(IDEA);
  });
});

describe("About you", () => {
  const quietBoard = () => ({ [board()]: () => ({ status: 200, data: boardPage([boardStory()]) }) });

  it("is folded, says what it is for, and sends what was picked with the idea", async () => {
    const sent = serve({ ...quietBoard(), [SUBMIT]: () => ({ status: 200, data: newVerdict() }) });
    await open();
    const toggle = screen.getByTestId(SUGGEST_TEST_IDS.aboutYouToggle);
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    expect(within(toggle).getByText(SUGGEST_UI.aboutYouEmpty)).toBeTruthy();
    await fireEvent.press(toggle);
    await fireEvent.press(screen.getByRole("button", { name: new RegExp(`^${SUGGEST_UI.fieldClass}`) }));
    await fireEvent.press(await screen.findByRole("radio", { name: "Warlock" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Professions: Tailoring" }));
    expect(within(screen.getByTestId(SUGGEST_TEST_IDS.aboutYouToggle)).getByText("Warlock, Tailoring · Change")).toBeTruthy();
    expect(screen.getByText(SUGGEST_UI.aboutYouSent)).toBeTruthy();
    await writeAndSend();
    expect(sent.find((each) => each.route === SUBMIT)?.body).toMatchObject({ context: { class_id: "warlock", professions: ["tailoring"] } });
  });

  it("starts from the saved player, says so, and can be cleared", async () => {
    writeStored(PLAYER_SETTINGS_STORAGE_KEY, { faction: FACTION.horde, classId: "mage", level: 25, characterSlug: null, zoneId: null, position: null });
    serve(quietBoard());
    await open();
    expect(within(screen.getByTestId(SUGGEST_TEST_IDS.aboutYouToggle)).getByText(/^Using your saved Mage, 21–30/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(SUGGEST_TEST_IDS.aboutYouToggle));
    await fireEvent.press(screen.getByRole("button", { name: SUGGEST_UI.aboutYouClear }));
    expect(within(screen.getByTestId(SUGGEST_TEST_IDS.aboutYouToggle)).getByText(SUGGEST_UI.aboutYouEmpty)).toBeTruthy();
  });
});

describe("a shared link to a story", () => {
  it("shows a story that is not on the loaded board above it", async () => {
    serve({
      [board()]: () => ({ status: 200, data: boardPage([boardStory()]) }),
      [`GET /wow/feature-requests/${STORY_IDS.gold}`]: () => ({ status: 200, data: boardStory({ id: STORY_IDS.gold, title: "Linked story" }) }),
    });
    await open(`${PAGE}?r=${STORY_IDS.gold}`);
    expect(await screen.findByText("Linked story")).toBeTruthy();
    expect(screen.getByText("Alchemy leveling route")).toBeTruthy();
  });

  it("follows a merged story to the one it was merged into, in place, so Back leaves the screen", async () => {
    const sent = serve({
      [board()]: () => ({ status: 200, data: boardPage([boardStory()]) }),
      [`GET /wow/feature-requests/${STORY_IDS.declined}`]: () => ({ status: 200, data: { merged_into_id: STORY_IDS.gold } }),
      [`GET /wow/feature-requests/${STORY_IDS.gold}`]: () => ({ status: 200, data: boardStory({ id: STORY_IDS.gold, title: "Merged into this" }) }),
    });
    await open(`${PAGE}?r=${STORY_IDS.declined}`);
    expect(await screen.findByText("Merged into this")).toBeTruthy();
    expect(sent.map((request) => request.route)).toContain(`GET /wow/feature-requests/${STORY_IDS.gold}`);
    await act(async () => router.back());
    expect(screen.queryByTestId(SUGGEST_TEST_ID)).toBeNull();
  });
});

describe("what this screen needs from the phone", () => {
  it("gives the shared code a random id and a store that keeps text for the visit", () => {
    const platform = getWowPlatform();
    expect(platform.randomUuid()).toMatch(/^[0-9a-f-]{36}$/);
    expect(platform.visitStorage.read("nothing")).toBeNull();
    platform.visitStorage.write("draft", "kept");
    expect(platform.visitStorage.read("draft")).toBe("kept");
    platform.visitStorage.remove("draft");
    expect(platform.visitStorage.read("draft")).toBeNull();
  });

  it("uses the website's Turnstile site key", () => {
    expect(getWowPlatform().turnstileSiteKey()).toMatch(/^0x/);
  });
});
