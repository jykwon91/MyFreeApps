import { RAID_POLLING, RAID_STATE_LABEL } from "@mygamingassistant/api-client/wow/data/raidPage";
import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { NOT_FOUND_MESSAGE, NO_RESPONSE_MESSAGE, SERVER_PROBLEM_MESSAGE } from "@mygamingassistant/api-client/wow/lib/raidPageError";
import { formatRaidClock, formatRaidDay } from "@mygamingassistant/api-client/wow/lib/raidTime";
import { seatsLabel } from "@mygamingassistant/api-client/wow/lib/raidLabels";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { serve } from "@platform/mobile/test-support/fakeServer";
import type { FakeRoute } from "@platform/mobile/test-support/types/FakeRoute";
import type { SentRequest } from "@platform/mobile/test-support/types/SentRequest";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import type { ReactTestRendererJSON } from "react-test-renderer";
import { AccessibilityInfo, Linking } from "react-native";
import { RAID_DESCRIPTION_LINES, RAID_MESSAGES, RAID_TEST_IDS, RAID_TITLE } from "../src/constants/wowRaid";
import RaidBody from "../src/features/wow/raids/RaidBody";
import RaidGroupsSection from "../src/features/wow/raids/RaidGroupsSection";
import { ScrollBackContext } from "../src/features/wow/shared/ScrollBackContext";
import { store } from "../src/lib/store";
import { raidBannerUri, raidIconUri } from "../src/utils/raidUris";
import { renderApp } from "../test-support/renderApp";
import { RAID_DISCORD_URL, RAID_TEST_TITLE, RAID_WEB_ID, testRaidEntry, testRaidGroups, testRaidPage } from "../test-support/wowRaidFixtures";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const PAGE = `/wow-forever/raids/${RAID_WEB_ID}`;
const ASK = `GET /wow/raids/${RAID_WEB_ID}`;
const ok = (data: unknown): FakeRoute => () => ({ status: 200, data });
const fail = (status: number): FakeRoute => () => ({ status, data: { detail: "no" } });
const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
const announcePolite = jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions");

afterAll(() => {
  openURL.mockRestore();
  announce.mockRestore();
  announcePolite.mockRestore();
});
const reads = (sent: SentRequest[]) => sent.filter((request) => request.route === ASK).length;
const row = (label: string) => screen.getByLabelText(label);

function api(route: FakeRoute = ok(testRaidPage())) {
  return serve({ [ASK]: route });
}

/** The titles the native navigation headers carry, which show up only as a prop of the header's native view. */
function headerTitles(node: ReactTestRendererJSON | ReactTestRendererJSON[] | null = screen.toJSON()): string[] {
  if (node === null) return [];
  if (Array.isArray(node)) return node.flatMap((each) => headerTitles(each));
  const own = typeof node.props.title === "string" ? [node.props.title] : [];
  return [...own, ...(node.children ?? []).flatMap((child) => (typeof child === "string" ? [] : headerTitles(child)))];
}

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
  openURL.mockClear();
  announce.mockClear();
  announcePolite.mockClear();
});

describe("the raid screen", () => {
  it("shows the raid as its Discord post does: header, about, line-up, lists and footer, each under its heading", async () => {
    const page = testRaidPage();
    api(ok(page));
    await renderApp(PAGE);
    const header = await screen.findByTestId(RAID_TEST_IDS.header);
    expect(within(header).getByRole("header", { name: RAID_TEST_TITLE })).toBeTruthy();
    expect(within(header).getByText("Onyxia's Lair · Leader: Test Character 1")).toBeTruthy();
    expect(within(header).getByText(RAID_STATE_LABEL.open)).toBeTruthy();
    expect(within(header).getByText(seatsLabel(page))).toBeTruthy();
    expect(within(header).getByText(`${formatRaidDay(page.starts_at)} · ${formatRaidClock(page.starts_at)}`)).toBeTruthy();
    expect(within(header).getByText(" (in 3 days)")).toBeTruthy();
    expect(within(header).getByText("Sign-ups close in 3 days")).toBeTruthy();
    expect(headerTitles()).toContain(RAID_TEST_TITLE);
    expect(screen.getByText("Bring fire resistance. Ask @Test Role about invites.")).toBeTruthy();
    for (const heading of [RAID_PAGE_COPY.aboutHeading, RAID_PAGE_COPY.signupsHeading, "Tanks", "Mage", "Tentative · Bench · Absence", "Tentative", "Bench"]) {
      expect(screen.getByRole("header", { name: heading })).toBeTruthy();
    }
    expect(screen.queryByTestId(RAID_TEST_IDS.groups)).toBeNull();
    expect(screen.getByText("Updated just now")).toBeTruthy();
    expect(screen.getByRole("button", { name: RAID_PAGE_COPY.refresh })).toBeTruthy();
  });

  it("gives the roles their counts and every player one row that says everything the row shows", async () => {
    api();
    await renderApp(PAGE);
    await screen.findByTestId(RAID_TEST_IDS.header);
    expect(screen.getByLabelText("Tanks 1/2")).toBeTruthy();
    expect(screen.getByLabelText("Ranged 2")).toBeTruthy();
    expect(row("1, Test Character 1, Protection Warrior, late")).toBeTruthy();
    expect(row("2, Test Character 2, Frost Mage")).toBeTruthy();
    expect(row("3, Test Character 3, Mage, queued")).toBeTruthy();
    expect(row("Test Character 4, Protection Warrior")).toBeTruthy();
    expect(screen.getAllByTestId(RAID_TEST_IDS.row)).toHaveLength(5);
    expect(within(row("3, Test Character 3, Mage, queued")).getByText("queued")).toBeTruthy();
    expect(within(row("1, Test Character 1, Protection Warrior, late")).getByText("late")).toBeTruthy();
  });

  it("folds Absence shut under its count and opens it on a tap", async () => {
    api();
    await renderApp(PAGE);
    await screen.findByTestId(RAID_TEST_IDS.header);
    expect(screen.queryByLabelText("Test Character 6, Protection Warrior")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: RAID_MESSAGES.listCount("Absence", 2) }));
    expect(row("Test Character 6, Protection Warrior")).toBeTruthy();
    expect(row("Test Character 7, Protection Warrior")).toBeTruthy();
  });

  it("opens the raid's post in Discord from the main button", async () => {
    api();
    await renderApp(PAGE);
    await fireEvent.press(await screen.findByRole("button", { name: RAID_PAGE_COPY.openInDiscord }));
    expect(openURL).toHaveBeenCalledWith(RAID_DISCORD_URL);
  });

  it("leaves the Discord button out when the raid has no post, and the About card when it has no description", async () => {
    api(ok(testRaidPage({ discord_url: null, description: [] })));
    await renderApp(PAGE);
    await screen.findByTestId(RAID_TEST_IDS.header);
    expect(screen.queryByRole("button", { name: RAID_PAGE_COPY.openInDiscord })).toBeNull();
    expect(screen.queryByText(RAID_PAGE_COPY.aboutHeading)).toBeNull();
  });

  it("says plainly that nobody has signed up, and points to Discord", async () => {
    api(ok(testRaidPage({ columns: [], lists: [] })));
    await renderApp(PAGE);
    const empty = await screen.findByTestId(RAID_TEST_IDS.noSignups);
    expect(within(empty).getByText(RAID_PAGE_COPY.noSignups)).toBeTruthy();
    expect(within(empty).getByRole("button", { name: RAID_PAGE_COPY.openInDiscord })).toBeTruthy();
    expect(screen.queryByTestId(RAID_TEST_IDS.lists)).toBeNull();
  });

  it("shows the leader's groups above the line-up, with how many seated players are in none", async () => {
    api(ok(testRaidPage({ groups: testRaidGroups() })));
    await renderApp(PAGE);
    const groups = await screen.findByTestId(RAID_TEST_IDS.groups);
    expect(within(groups).getByRole("header", { name: "Group 1" })).toBeTruthy();
    expect(within(groups).getByRole("header", { name: "Group 2" })).toBeTruthy();
    expect(within(groups).getAllByText("1/5")).toHaveLength(2);
    expect(within(groups).getByText("Not in a group yet: 1 seated player")).toBeTruthy();
  });

  it("says when the groups are shared but empty", async () => {
    api(ok(testRaidPage({ groups: testRaidGroups({ groups: [], unplaced: 0 }) })));
    await renderApp(PAGE);
    expect(await screen.findByText(RAID_PAGE_COPY.noGroups)).toBeTruthy();
  });

  it("shows the banner only for art on the site, and the state in words for a cancelled raid", async () => {
    api(ok(testRaidPage({ state: "cancelled", cancel_reason: "Test reason", banner_url: null })));
    await renderApp(PAGE);
    await screen.findByTestId(RAID_TEST_IDS.header);
    expect(screen.queryByTestId(RAID_TEST_IDS.banner)).toBeNull();
    expect(screen.getByText(RAID_STATE_LABEL.cancelled)).toBeTruthy();
    expect(screen.getByText(/Test reason/)).toBeTruthy();
  });

  it("draws the banner from the site for a path on it", async () => {
    api();
    await renderApp(PAGE);
    await screen.findByTestId(RAID_TEST_IDS.header);
    expect(screen.getByTestId(RAID_TEST_IDS.banner, { includeHiddenElements: true })).toBeTruthy();
  });
});

describe("a link to the screen that isn't a raid", () => {
  it("is not found with no request at all, when the id isn't 32 hex digits", async () => {
    const sent = api();
    await renderApp("/wow-forever/raids/not-an-id");
    const notFound = await screen.findByTestId(RAID_TEST_IDS.notFound);
    expect(within(notFound).getByText(RAID_MESSAGES.invalidLink)).toBeTruthy();
    expect(reads(sent)).toBe(0);
    expect(headerTitles()).toContain(RAID_TITLE);
  });

  it.each([
    ["404", 404],
    ["422", 422],
  ])("is not found when the server answers %s", async (_name, status) => {
    api(fail(status));
    await renderApp(PAGE);
    const notFound = await screen.findByTestId(RAID_TEST_IDS.notFound);
    expect(within(notFound).getByText(NOT_FOUND_MESSAGE)).toBeTruthy();
    expect(within(notFound).getByRole("header", { name: RAID_PAGE_COPY.notFoundTitle })).toBeTruthy();
  });

  it("opens the link field, in this screen's place, when the app was opened on it", async () => {
    api(fail(404));
    await renderApp(PAGE);
    await fireEvent.press(await screen.findByRole("button", { name: RAID_MESSAGES.openAnother }));
    expect(await screen.findByTestId(RAID_TEST_IDS.entry)).toBeTruthy();
    expect(screen).toHavePathname("/wow-forever/raids");
    await act(async () => router.dismissAll());
  });
});

describe("a raid that can't be read", () => {
  it("says so with a try again that stays put, and shows the raid when it answers", async () => {
    let answer: FakeRoute = fail(500);
    api(() => answer({}, {}));
    await renderApp(PAGE);
    const failure = await screen.findByTestId(RAID_TEST_IDS.failure);
    expect(within(failure).getByText(SERVER_PROBLEM_MESSAGE)).toBeTruthy();
    expect(within(failure).getByRole("header", { name: RAID_PAGE_COPY.loadErrorTitle })).toBeTruthy();
    answer = ok(testRaidPage());
    await fireEvent.press(within(failure).getByRole("button", { name: RAID_PAGE_COPY.retry }));
    expect(await screen.findByTestId(RAID_TEST_IDS.header)).toBeTruthy();
    expect(screen.queryByTestId(RAID_TEST_IDS.failure)).toBeNull();
  });

  it("says the server had a problem for any other 4xx, never the words the server sent", async () => {
    api(fail(403));
    await renderApp(PAGE);
    const failure = await screen.findByTestId(RAID_TEST_IDS.failure);
    expect(within(failure).getByText(SERVER_PROBLEM_MESSAGE)).toBeTruthy();
    expect(screen.queryByText("no")).toBeNull();
  });

  it("says the server can't be reached when no answer comes", async () => {
    api(() => Promise.reject(new Error("Network Error")));
    await renderApp(PAGE);
    expect(await screen.findByText(NO_RESPONSE_MESSAGE)).toBeTruthy();
  });

  it("keeps the raid on screen when a refresh fails, and says what happened once", async () => {
    let answer: FakeRoute = ok(testRaidPage());
    const sent = api(() => answer({}, {}));
    await renderApp(PAGE);
    await screen.findByTestId(RAID_TEST_IDS.header);
    answer = fail(500);
    await fireEvent.press(screen.getByRole("button", { name: RAID_PAGE_COPY.refresh }));
    const failure = `${RAID_PAGE_COPY.refreshFailed} ${SERVER_PROBLEM_MESSAGE}`;
    expect(await screen.findByText(failure)).toBeTruthy();
    expect(screen.getByTestId(RAID_TEST_IDS.header)).toBeTruthy();
    expect(reads(sent)).toBe(2);
    expect(announcePolite.mock.calls.filter(([message]) => message === failure)).toHaveLength(1);
  });

  it("holds every read back after too many requests, says so once aloud, and reads again by itself", async () => {
    let answer: FakeRoute = fail(429);
    const sent = api(() => answer({}, {}));
    await renderApp(PAGE);
    expect(await screen.findByText(RAID_MESSAGES.held("60 seconds"))).toBeTruthy();
    expect(reads(sent)).toBe(1);
    expect(announce).toHaveBeenCalledWith(RAID_MESSAGES.heldStart);
    answer = ok(testRaidPage());
    await act(async () => jest.advanceTimersByTimeAsync(30_000));
    expect(reads(sent)).toBe(1);
    expect(screen.getByText(RAID_MESSAGES.held("30 seconds"))).toBeTruthy();
    expect(announce.mock.calls.filter(([message]) => message === RAID_MESSAGES.heldStart)).toHaveLength(1);
    await act(async () => jest.advanceTimersByTimeAsync(31_000));
    expect(await screen.findByTestId(RAID_TEST_IDS.header)).toBeTruthy();
    expect(reads(sent)).toBe(2);
    expect(announce).toHaveBeenCalledWith(RAID_MESSAGES.heldEnded);
  });
});

describe("the raid screen's re-reads", () => {
  it("sends nothing when the network comes back during a wait, and reads again when the wait ends", async () => {
    let answer: FakeRoute = fail(429);
    const sent = api(() => answer({}, {}));
    await renderApp(PAGE);
    expect(await screen.findByText(RAID_MESSAGES.held("60 seconds"))).toBeTruthy();
    expect(reads(sent)).toBe(1);
    await act(async () => {
      store.dispatch(baseApi.internalActions.onOnline());
    });
    expect(reads(sent)).toBe(1);
    answer = ok(testRaidPage());
    await act(async () => jest.advanceTimersByTimeAsync(61_000));
    expect(reads(sent)).toBe(2);
  });

  it("reads again at once when the network comes back, outside a wait", async () => {
    const sent = api();
    await renderApp(PAGE);
    await screen.findByTestId(RAID_TEST_IDS.header);
    await act(async () => {
      store.dispatch(baseApi.internalActions.onOnline());
    });
    expect(reads(sent)).toBe(2);
  });

  it("reads again as soon as a wait ends that began on a refresh of a raid already on screen", async () => {
    let answer: FakeRoute = ok(testRaidPage());
    const sent = api(() => answer({}, {}));
    await renderApp(PAGE);
    await screen.findByTestId(RAID_TEST_IDS.header);
    answer = fail(429);
    await fireEvent.press(screen.getByRole("button", { name: RAID_PAGE_COPY.refresh }));
    expect(await screen.findByText(RAID_MESSAGES.held("60 seconds"))).toBeTruthy();
    expect(reads(sent)).toBe(2);
    answer = ok(testRaidPage());
    await act(async () => jest.advanceTimersByTimeAsync(61_000));
    expect(reads(sent)).toBe(3);
    expect(screen.queryByText(/^Too many requests/)).toBeNull();
    expect(screen.getByTestId(RAID_TEST_IDS.header)).toBeTruthy();
  });

  it("counts 'Updated' from the latest read, though an unchanged raid comes back identical", async () => {
    const sent = api();
    await renderApp(PAGE);
    await screen.findByTestId(RAID_TEST_IDS.header);
    await act(async () => jest.advanceTimersByTimeAsync(RAID_POLLING.pollingInterval + 1_000));
    expect(reads(sent)).toBe(2);
    expect(screen.getByText(/^Updated (just now|\d+ seconds? ago)$/)).toBeTruthy();
  });

  it("offers Open in Discord only for an https link", async () => {
    api(ok({ ...testRaidPage(), discord_url: "intent://not-a-post" }));
    await renderApp(PAGE);
    await screen.findByTestId(RAID_TEST_IDS.header);
    expect(screen.queryByRole("button", { name: RAID_PAGE_COPY.openInDiscord })).toBeNull();
  });

  it("opens the raid from its id written with dashes, as the entry field takes it", async () => {
    api();
    await renderApp(`/wow-forever/raids/${RAID_WEB_ID.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")}`);
    expect(await screen.findByTestId(RAID_TEST_IDS.header)).toBeTruthy();
  });
});

describe("the groups section", () => {
  const props = { groups: testRaidGroups(), iconsVersion: "test" };

  it("scrolls into view when a link to the groups opened the screen", async () => {
    const scrollBack = jest.fn();
    await render(
      <ScrollBackContext.Provider value={scrollBack}>
        <RaidGroupsSection {...props} isTarget />
      </ScrollBackContext.Provider>,
    );
    expect(scrollBack).toHaveBeenCalledTimes(1);
  });

  it("stays where it is otherwise", async () => {
    const scrollBack = jest.fn();
    await render(
      <ScrollBackContext.Provider value={scrollBack}>
        <RaidGroupsSection {...props} isTarget={false} />
      </ScrollBackContext.Provider>,
    );
    expect(scrollBack).not.toHaveBeenCalled();
  });
});

describe("the description above the groups", () => {
  const lines = (count: number) => ({ nativeEvent: { lines: Array.from({ length: count }, () => ({})) } });
  const long = testRaidPage({ description: [{ kind: "text", text: "A long description." }], groups: testRaidGroups() });
  const body = (page: typeof long, scrollBack: jest.Mock) => (
    <ToastProvider bottomOffset={0}>
      <ScrollBackContext.Provider value={scrollBack}>
        <RaidBody fetchedAt={undefined} isFetching={false} msLeft={0} now={Date.now()} onRefresh={() => {}} page={page} problem={null} showGroups />
      </ScrollBackContext.Provider>
    </ToastProvider>
  );

  it("scrolls to the groups only once it has its final height, after it is held to a few lines", async () => {
    const scrollBack = jest.fn();
    await render(body(long, scrollBack));
    expect(scrollBack).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId(RAID_TEST_IDS.description), "textLayout", lines(RAID_DESCRIPTION_LINES + 4));
    expect(scrollBack).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId(RAID_TEST_IDS.description), "textLayout", lines(RAID_DESCRIPTION_LINES));
    expect(scrollBack).toHaveBeenCalledTimes(1);
  });

  it("scrolls at the first layout when the description is short, and at once when there is none", async () => {
    const scrollBack = jest.fn();
    const view = await render(body(long, scrollBack));
    await fireEvent(screen.getByTestId(RAID_TEST_IDS.description), "textLayout", lines(2));
    expect(scrollBack).toHaveBeenCalledTimes(1);
    const none = jest.fn();
    await view.unmount();
    await render(body({ ...long, description: [] }, none));
    expect(none).toHaveBeenCalledTimes(1);
  });

  it("is held to a few lines again only while it is long: a shorter description after a poll shows in full", async () => {
    const scrollBack = jest.fn();
    const view = await render(body(long, scrollBack));
    await fireEvent(screen.getByTestId(RAID_TEST_IDS.description), "textLayout", lines(RAID_DESCRIPTION_LINES + 4));
    expect(screen.getByTestId(RAID_TEST_IDS.description).props.numberOfLines).toBe(RAID_DESCRIPTION_LINES);
    expect(screen.getByText(RAID_MESSAGES.showMore)).toBeTruthy();
    await view.rerender(body({ ...long, description: [{ kind: "text", text: "Short." }] }, scrollBack));
    expect(screen.getByTestId(RAID_TEST_IDS.description).props.numberOfLines).toBeUndefined();
    expect(screen.queryByText(RAID_MESSAGES.showMore)).toBeNull();
  });
});

describe("the raid's pictures", () => {
  it("come from the site: the bot's icons by name and version, the banner only from a path on it", () => {
    expect(raidIconUri("warrior_fury", "test")).toBe("https://mygamingassistant.myfreeapps.org/api/discord/raid-icons/warrior_fury.png?v=test");
    expect(raidBannerUri("/api/discord/raid-banners/onyxia.png?v=test")).toBe("https://mygamingassistant.myfreeapps.org/api/discord/raid-banners/onyxia.png?v=test");
    expect(raidBannerUri("https://elsewhere.example/a.png")).toBeNull();
    expect(raidBannerUri("//elsewhere.example/a.png")).toBeNull();
    expect(raidBannerUri(null)).toBeNull();
  });

  it("is a row a screen reader reaches in one stop", async () => {
    api(ok(testRaidPage({ columns: [{ key: "tank", label: "Tanks", icon: "role_tank", count: 1, limit: 2, entries: [testRaidEntry(1, { late: true, queued: true })] }] })));
    await renderApp(PAGE);
    const only = await screen.findByLabelText("1, Test Character 1, Protection Warrior, late, queued");
    expect(only.props.accessible).toBe(true);
  });
});
