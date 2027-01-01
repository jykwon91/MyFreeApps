import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import api from "@platform/core/lib/api";
import { MIN_TOUCH_TARGET, SHOWING_LAST_LOADED_MESSAGE } from "@platform/mobile";
import { SHOWN } from "@platform/mobile/test-support/shown";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { Alert, Linking, StyleSheet } from "react-native";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES, SAVINGS_WRITE_MESSAGES as WRITE_MESSAGES } from "../src/constants/savings";
import SavingsScreen from "../src/features/savings/SavingsScreen";
import { anIdea, startSavingsServer } from "../test-support/savingsServer";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";

jest.mock("expo-router", () => ({
  useIsFocused: () => false,
  useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));

const originalAdapter = api.defaults.adapter;

beforeEach(() => {
  resetSignedInStore();
  jest.clearAllMocks();
  jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
  jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

async function loaded() {
  await renderScreen(<SavingsScreen />);
  await screen.findByTestId("savings-body");
}

/** The separate pieces of text a block is made of, which is where a line may break between. */
function shownPieces(testID: string): string[] {
  return within(screen.getByTestId(testID, SHOWN)).getAllByText(/./, SHOWN).map((node) => String(node.props.children));
}

/** The text a block shows. */
function shown(testID: string): string {
  return shownPieces(testID).join("");
}

async function openIdea(id: string) {
  await fireEvent.press(screen.getByTestId(`savings-idea-${id}-toggle`));
  await screen.findByTestId(`savings-idea-${id}-details`);
}

async function pressAlertButton(text: string) {
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
  await act(async () => buttons.find((button) => button.text === text)?.onPress?.());
}

describe("the savings screen", () => {
  it("shows the yearly total as a range in whole dollars, with when research last ran and runs next", async () => {
    startSavingsServer();
    await loaded();
    expect(shown("savings-total")).toBe("$870–$1,020");
    expect(screen.getByText("Nov 27, 12:00 PM")).toBeTruthy();
    expect(screen.getByText("Nov 28, 12:00 PM")).toBeTruthy();
    expect(screen.getByTestId("savings-runs-left")).toHaveTextContent(MSG.runsLeft(2, 3));
  });

  it("shows one figure when the range is a single amount, rounds to whole dollars, and keeps large and zero amounts exact", async () => {
    startSavingsServer({
      total_savings_low_cents: 100_000_000, total_savings_high_cents: 100_000_000,
      ideas: [
        anIdea({ id: "i1", title: "Test idea 1", savings_low_cents: 12_049, savings_high_cents: 12_049 }),
        anIdea({ id: "i2", title: "Test idea 2", savings_low_cents: 12_050, savings_high_cents: 12_050 }),
        anIdea({ id: "i3", title: "Test idea 3", savings_low_cents: 0, savings_high_cents: 0 }),
        anIdea({ id: "i4", title: "Test idea 4", savings_low_cents: 99_999_900, savings_high_cents: 100_000_000 }),
      ],
    });
    await loaded();
    expect(shown("savings-total")).toBe("$1,000,000");
    expect(shown("savings-idea-i1-amount")).toBe("$120");
    expect(shown("savings-idea-i2-amount")).toBe("$121");
    expect(shown("savings-idea-i3-amount")).toBe("$0");
    expect(shown("savings-idea-i4-amount")).toBe("$999,999–$1,000,000");
  });

  it("breaks a very large range only after its dash, each figure whole and shrinking to fit rather than splitting", async () => {
    startSavingsServer({ total_savings_low_cents: 150_100, total_savings_high_cents: 100_000_093_000 });
    await loaded();
    expect(shown("savings-total")).toBe("$1,501–$1,000,000,930");
    expect(shownPieces("savings-total")).toEqual(["$1,501–", "$1,000,000,930"]);
    within(screen.getByTestId("savings-total", SHOWN)).getAllByText(/./, SHOWN).forEach((piece) => {
      expect(piece.props.adjustsFontSizeToFit).toBe(true);
      expect(piece.props.numberOfLines).toBe(1);
      expect(StyleSheet.flatten(piece.props.style).fontSize).toBe(24);
    });
  });

  it("gives a row's range the same break points", async () => {
    startSavingsServer({ ideas: [anIdea({ id: "big", savings_low_cents: 100_100, savings_high_cents: 100_000_093_000 })] });
    await loaded();
    expect(shownPieces("savings-idea-big-amount")).toEqual(["$1,001–", "$1,000,000,930"]);
  });

  it("lists the ideas in the server's order, each read as one button in words", async () => {
    startSavingsServer();
    await loaded();
    const rows = screen.getAllByTestId(/^savings-idea-i\d$/);
    expect(rows.map((row) => row.props.testID)).toEqual(["savings-idea-i2", "savings-idea-i1"]);
    expect(screen.getByTestId("savings-idea-i2-toggle")).toHaveProp(
      "accessibilityLabel",
      "Test card offer, between 750 dollars and 900 dollars a year, Credit cards, Some effort, ends Dec 31, 2026",
    );
    expect(screen.getByTestId("savings-idea-i1-toggle")).toHaveProp("accessibilityLabel", "Test idea 1, 120 dollars a year, Subscriptions, Quick to do");
    expect(screen.getByTestId("savings-idea-i2-toggle")).toHaveProp("accessibilityState", { expanded: false });
  });

  it("keeps every row and button a full touch target tall", async () => {
    startSavingsServer();
    await loaded();
    for (const id of ["savings-idea-i2-toggle", "savings-research-now", "savings-turn-off"]) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    }
  });

  it("opens one idea at a time to its reasons, steps and card terms, and closes it again", async () => {
    startSavingsServer();
    await loaded();
    expect(screen.queryByTestId("savings-idea-i2-details")).toBeNull();
    await openIdea("i2");
    expect(screen.getByTestId("savings-idea-i2-toggle")).toHaveProp("accessibilityState", { expanded: true });
    expect(screen.queryByTestId("savings-idea-i1-details")).toBeNull();
    const terms = within(screen.getByTestId("savings-card-terms"));
    expect(terms.getByText("60,000 points")).toBeTruthy();
    expect(terms.getByText("$4,000 within 3 months")).toBeTruthy();
    expect(terms.getByText("$95")).toBeTruthy();
    expect(terms.queryByText(MSG.firstYearValue)).toBeNull();
    await fireEvent.press(screen.getByTestId("savings-idea-i2-toggle"));
    expect(screen.queryByTestId("savings-idea-i2-details")).toBeNull();
    await openIdea("i1");
    expect(screen.getByText("Test reason one.")).toBeTruthy();
    expect(screen.getByText("1. Test step one")).toBeTruthy();
    expect(screen.getByText("2. Test step two")).toBeTruthy();
    expect(screen.getByText(MSG.lastChecked("Nov 27, 12:00 PM"))).toBeTruthy();
    expect(screen.queryByTestId("savings-card-terms")).toBeNull();
  });

  it("opens an https source in the browser by its site name, and shows any other as plain text", async () => {
    startSavingsServer();
    await loaded();
    await openIdea("i2");
    const link = screen.getByRole("link", { name: "testbank.example" });
    expect(link).toHaveProp("accessibilityHint", MESSAGES.sourceOpens);
    await fireEvent.press(link);
    expect(Linking.openURL).toHaveBeenCalledWith("https://www.testbank.example/card");
    expect(screen.getByText("insecure.example")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "insecure.example" })).toBeNull();
  });

  it("takes a mortgage idea to the mortgages screen and a utilities idea to utility plans", async () => {
    startSavingsServer({ ideas: [anIdea({ id: "m1", category: "mortgage", title: "Test refinance" }), anIdea({ id: "u1", category: "utilities", title: "Test plan" })] });
    await loaded();
    await openIdea("m1");
    await fireEvent.press(screen.getByRole("link", { name: "See your mortgages" }));
    expect(router.push).toHaveBeenCalledWith("/mortgages");
    await openIdea("u1");
    await fireEvent.press(screen.getByRole("link", { name: "Compare your utility plans" }));
    expect(router.push).toHaveBeenCalledWith("/utility-plans");
  });

  it("filters by category with a chip for each category that has an idea, and falls back to all when the last one in it goes", async () => {
    const server = startSavingsServer();
    await loaded();
    const chips = within(screen.getByTestId("savings-filter"));
    expect(chips.getAllByRole("radio").map((chip) => chip.props.accessibilityLabel)).toEqual([
      MSG.allCategories, "Credit cards", "Subscriptions",
    ]);
    await fireEvent.press(chips.getByRole("radio", { name: "Credit cards" }));
    expect(screen.queryByTestId("savings-idea-i1")).toBeNull();
    expect(screen.getByTestId("savings-idea-i2")).toBeTruthy();
    await openIdea("i2");
    await fireEvent.press(screen.getByTestId("savings-idea-done"));
    await waitFor(() => expect(screen.queryByTestId("savings-idea-i2")).toBeNull());
    expect(server.overview.ideas.map((idea) => idea.id)).toEqual(["i1"]);
    expect(screen.getByTestId("savings-idea-i1")).toBeTruthy();
    expect(within(screen.getByTestId("savings-filter")).getByRole("radio", { name: MSG.allCategories })).toHaveProp("accessibilityState", expect.objectContaining({ checked: true }));
  });
});

describe("a chosen category", () => {
  it("is forgotten when its last idea goes, so a later idea in it doesn't narrow the list again", async () => {
    const server = startSavingsServer();
    await loaded();
    await fireEvent.press(within(screen.getByTestId("savings-filter")).getByRole("radio", { name: "Credit cards" }));
    await openIdea("i2");
    await fireEvent.press(screen.getByTestId("savings-idea-done"));
    await waitFor(() => expect(screen.queryByTestId("savings-idea-i2")).toBeNull());
    server.overview = { ...server.overview, ideas: [...server.overview.ideas, anIdea({ id: "i9", title: "Test new card", category: "credit_card" })] };
    await act(async () => {
      await screen.getByTestId("savings-screen").props.refreshControl.props.onRefresh();
    });
    await screen.findByTestId("savings-idea-i9");
    expect(screen.getByTestId("savings-idea-i1")).toBeTruthy();
  });
});

describe("marking an idea done or dismissed", () => {
  it("sends done, shows it working on the button until the answer, then takes the idea off the list with a toast", async () => {
    const server = startSavingsServer();
    server.holdWrites();
    await loaded();
    await openIdea("i1");
    await fireEvent.press(screen.getByTestId("savings-idea-done"));
    await waitFor(() => expect(screen.getByTestId("savings-idea-done")).toHaveProp("accessibilityState", expect.objectContaining({ busy: true, disabled: true })));
    expect(screen.getByTestId("savings-idea-dismiss")).toHaveProp("accessibilityState", expect.objectContaining({ disabled: true }));
    expect(within(screen.getByTestId("savings-idea-done")).getByText(MSG.markingDone)).toBeTruthy();
    await act(async () => server.releaseWrites());
    expect(await screen.findByText(MSG.markedDone)).toBeTruthy();
    expect(server.writes).toEqual([{ method: "patch", url: "/savings/ideas/i1", body: { status: "done" } }]);
    await waitFor(() => expect(screen.queryByTestId("savings-idea-i1")).toBeNull());
  });

  it("asks before dismissing, sends nothing on keep, and dismisses on confirm", async () => {
    const server = startSavingsServer();
    await loaded();
    await openIdea("i1");
    await fireEvent.press(screen.getByTestId("savings-idea-dismiss"));
    expect(Alert.alert).toHaveBeenCalledWith(MESSAGES.dismissTitle, MESSAGES.dismissBody, expect.anything(), expect.anything());
    await pressAlertButton(MESSAGES.keepIdea);
    expect(server.writes).toEqual([]);
    expect(screen.getByTestId("savings-idea-i1")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("savings-idea-dismiss"));
    await pressAlertButton(MSG.dismiss);
    expect(await screen.findByText(MSG.dismissed)).toBeTruthy();
    expect(server.writes).toEqual([{ method: "patch", url: "/savings/ideas/i1", body: { status: "dismissed" } }]);
  });

  it("shows the dismissing on its own button once confirmed, and holds both buttons until the answer", async () => {
    const server = startSavingsServer();
    await loaded();
    await openIdea("i1");
    server.holdWrites();
    await fireEvent.press(screen.getByTestId("savings-idea-dismiss"));
    await pressAlertButton(MSG.dismiss);
    await waitFor(() => expect(screen.getByTestId("savings-idea-dismiss")).toHaveProp("accessibilityState", expect.objectContaining({ busy: true })));
    expect(within(screen.getByTestId("savings-idea-dismiss")).getByText(MSG.dismissing)).toBeTruthy();
    expect(screen.getByTestId("savings-idea-done")).toHaveProp("accessibilityState", expect.objectContaining({ disabled: true }));
    await act(async () => server.releaseWrites());
    await waitFor(() => expect(screen.queryByTestId("savings-idea-i1")).toBeNull());
  });

  it.each([
    ["a refusal with its own reason", 409, MSG.statusFailed],
    ["view-only access", 403, WRITE_MESSAGES.viewOnly],
    ["an idea that is gone", 404, MESSAGES.ideaGone],
    ["a crash with no reason", 500, WRITE_MESSAGES.ideaUnsure],
    ["no answer at all", 0, WRITE_MESSAGES.ideaUnsure],
  ])("says where it happened and keeps the idea when the server gives %s", async (_name, status, words) => {
    const server = startSavingsServer();
    server.failWritesWith = status;
    server.failureDetail = "Test refusal reason";
    await loaded();
    await openIdea("i1");
    await fireEvent.press(screen.getByTestId("savings-idea-done"));
    const expected = status === 409 ? "Test refusal reason" : words;
    expect(await screen.findByText(expected)).toBeTruthy();
    expect(screen.getByTestId("savings-idea-i1-details")).toBeTruthy();
    expect(screen.queryByText(MSG.markedDone)).toBeNull();
    server.failWritesWith = null;
    await fireEvent.press(screen.getByTestId("savings-idea-done"));
    await waitFor(() => expect(screen.queryByText(expected)).toBeNull());
  });
});

describe("research now and the daily switch", () => {
  it("starts research, shows it working, and says so", async () => {
    const server = startSavingsServer();
    await loaded();
    server.holdWrites();
    await fireEvent.press(screen.getByTestId("savings-research-now"));
    await waitFor(() => expect(screen.getByTestId("savings-research-now")).toHaveProp("accessibilityState", expect.objectContaining({ busy: true })));
    await act(async () => server.releaseWrites());
    expect(await screen.findByText(MSG.researchStarted)).toBeTruthy();
    expect(server.writes).toEqual([{ method: "post", url: "/savings/research", body: null }]);
  });

  it("shows the server's own reason when it refuses, and a plain one when it crashes", async () => {
    const server = startSavingsServer();
    await loaded();
    server.failWritesWith = 429;
    server.failureDetail = "Test daily limit reached";
    await fireEvent.press(screen.getByTestId("savings-research-now"));
    expect(await screen.findByText("Test daily limit reached")).toBeTruthy();
    server.failWritesWith = 500;
    await fireEvent.press(screen.getByTestId("savings-research-now"));
    expect(await screen.findByText(WRITE_MESSAGES.researchUnsure)).toBeTruthy();
  });

  it("disables Research now when no runs are left, and says when it works again", async () => {
    startSavingsServer({ manual_runs_left: 0, next_manual_run_at: "2026-11-28T09:30:00" });
    await loaded();
    expect(screen.getByTestId("savings-research-now")).toHaveProp("accessibilityState", expect.objectContaining({ disabled: true }));
    expect(screen.getByTestId("savings-runs-left")).toHaveTextContent(MSG.limitReached("Nov 28, 9:30 AM"));
  });

  it("shows a run going as an info banner, keeps the button busy, and says the next research comes after it", async () => {
    startSavingsServer({ run_in_progress: true, next_research_due_at: null });
    await loaded();
    expect(screen.getByText(MSG.runningBanner)).toBeTruthy();
    expect(screen.getByTestId("savings-research-now")).toHaveProp("accessibilityState", expect.objectContaining({ busy: true }));
    expect(screen.getByText(MSG.whileRunning)).toBeTruthy();
  });

  it.each([
    ["a last run that failed", "rate_limit_error", MSG.lastRunFailed],
    ["research that isn't set up on the server", "not_configured", MSG.notConfigured],
  ])("warns about %s and still lists the earlier ideas", async (_name, errorType, words) => {
    startSavingsServer({
      latest_run: { id: "r1", trigger: "scheduled", status: "failed", started_at: "2026-11-27T12:00:00", finished_at: "2026-11-27T12:01:00", error_type: errorType, ideas_found: 0 },
    });
    await loaded();
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.getByTestId("savings-idea-i1")).toBeTruthy();
  });

  it("turns research off, and back on from the off screen that says what is sent", async () => {
    const server = startSavingsServer();
    await loaded();
    await fireEvent.press(screen.getByTestId("savings-turn-off"));
    expect(await screen.findByTestId("savings-off")).toBeTruthy();
    expect(screen.getByText(MSG.turnedOff)).toBeTruthy();
    expect(server.writes).toEqual([{ method: "put", url: "/savings/settings", body: { enabled: false } }]);
    expect(screen.getByText(MSG.offBody)).toBeTruthy();
    expect(screen.queryByTestId("savings-ideas")).toBeNull();
    await fireEvent.press(screen.getByTestId("savings-turn-on"));
    expect(await screen.findByTestId("savings-body")).toBeTruthy();
    expect(screen.getByText(MSG.turnedOn)).toBeTruthy();
    expect(server.writes.at(-1)?.body).toEqual({ enabled: true });
  });

  it("keeps the off screen and says why when turning research on fails", async () => {
    const server = startSavingsServer({ research_enabled: false, ideas: [] });
    await renderScreen(<SavingsScreen />);
    await screen.findByTestId("savings-off");
    await screen.findByTestId("savings-turn-on");
    server.failWritesWith = 500;
    await fireEvent.press(screen.getByTestId("savings-turn-on"));
    expect(await screen.findByText(WRITE_MESSAGES.settingUnsure)).toBeTruthy();
    expect(screen.getByTestId("savings-off")).toBeTruthy();
  });
});

describe("a member who can only view", () => {
  it("sees the ideas and figures but no Research now, switch, Done or Dismiss", async () => {
    const server = startSavingsServer();
    server.role = "viewer";
    await renderScreen(<SavingsScreen />);
    await screen.findByTestId("savings-body");
    await waitFor(() => expect(screen.queryByTestId("savings-research-now")).toBeNull());
    expect(screen.queryByTestId("savings-turn-off")).toBeNull();
    await openIdea("i1");
    expect(screen.queryByTestId("savings-idea-done")).toBeNull();
    expect(screen.queryByTestId("savings-idea-dismiss")).toBeNull();
  });

  it("is told who can turn research on, with no switch, when it is off", async () => {
    const server = startSavingsServer({ research_enabled: false, ideas: [] });
    server.role = "viewer";
    await renderScreen(<SavingsScreen />);
    expect(await screen.findByText(MSG.offBodyViewer)).toBeTruthy();
    expect(screen.queryByTestId("savings-turn-on")).toBeNull();
  });

  it("is given no switch while its role can't be told either", async () => {
    const server = startSavingsServer({ research_enabled: false, ideas: [] });
    server.role = "unknown";
    await renderScreen(<SavingsScreen />);
    expect(await screen.findByText(MSG.offBodyViewer)).toBeTruthy();
    expect(screen.queryByTestId("savings-turn-on")).toBeNull();
  });
});

describe("when there are no ideas", () => {
  it.each([
    ["before the first run, to someone who can write", { last_researched_at: null }, "owner", MSG.emptyFirstRun],
    ["before the first run, to a viewer", { last_researched_at: null }, "viewer", MSG.emptyFirstRunViewer],
    ["after research found nothing", {}, "owner", MSG.emptyAll],
  ] as const)("says why %s", async (_name, setup, role, words) => {
    const server = startSavingsServer({ ideas: [], total_savings_low_cents: 0, total_savings_high_cents: 0, ...setup });
    server.role = role;
    await renderScreen(<SavingsScreen />);
    await waitFor(() => expect(screen.getByText(words)).toBeTruthy());
    expect(screen.getByTestId("savings-disclaimer")).toBeTruthy();
    expect(shown("savings-total")).toBe("$0");
  });
});

describe("loading and failing", () => {
  it("says so and retries when the ideas can't load", async () => {
    const server = startSavingsServer();
    server.failReadsWith = 500;
    await renderScreen(<SavingsScreen />);
    await screen.findByText(MESSAGES.loadFailedHeading);
    server.failReadsWith = null;
    await fireEvent.press(screen.getByRole("button", { name: MESSAGES.tryAgain }));
    await screen.findByTestId("savings-body");
    expect(screen.queryByText(MESSAGES.loadFailedHeading)).toBeNull();
  });

  it("keeps what it has, with a note, when a pull to refresh fails", async () => {
    const server = startSavingsServer();
    await loaded();
    server.failReadsWith = 500;
    await act(async () => {
      await screen.getByTestId("savings-screen").props.refreshControl.props.onRefresh();
    });
    expect(shown("savings-total")).toBe("$870–$1,020");
    expect(screen.getByText(SHOWING_LAST_LOADED_MESSAGE)).toBeTruthy();
  });
});
