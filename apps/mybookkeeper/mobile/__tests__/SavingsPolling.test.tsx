import { SAVINGS_POLL_MS } from "@mybookkeeper/api-client/constants/savings";
import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import api from "@platform/core/lib/api";
import { act, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { SAVINGS_SCREEN_MESSAGES as MESSAGES } from "../src/constants/savings";
import SavingsScreen from "../src/features/savings/SavingsScreen";
import { anIdea, startSavingsServer } from "../test-support/savingsServer";
import { renderScreen, resetSignedInStore } from "../test-support/renderScreen";
import { withFakeTimers } from "../test-support/withFakeTimers";

// Whether the screen is showing, as the navigation state says; a test leaves it to blur it.
let mockIsFocused = true;
const mockFocusListeners = new Set<() => void>();
jest.mock("expo-router", () => ({
  useIsFocused: () =>
    jest.requireActual<typeof import("react")>("react").useSyncExternalStore(
      (listener: () => void) => {
        mockFocusListeners.add(listener);
        return () => mockFocusListeners.delete(listener);
      },
      () => mockIsFocused,
    ),
  useFocusEffect: () => undefined,
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));

const originalAdapter = api.defaults.adapter;
const RUNNING = { run_in_progress: true, next_research_due_at: null };
const FINISHED = { run_in_progress: false, next_research_due_at: "2026-11-28T12:00:00" };

beforeEach(() => {
  mockIsFocused = true;
  resetSignedInStore();
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions").mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
  jest.restoreAllMocks();
});

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

function politeAnnouncements(): string[] {
  return jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions).mock.calls.map(([words]) => words);
}

describe("keeping the savings screen fresh while research runs", () => {
  it("re-reads every few seconds while a run is going, shows the new ideas when it ends, and stops asking", async () => {
    await withFakeTimers(async () => {
      const server = startSavingsServer(RUNNING);
      await renderScreen(<SavingsScreen />);
      await screen.findByText(MSG.runningBanner);
      const readsBefore = server.reads;

      server.overview = { ...server.overview, ...FINISHED, ideas: [anIdea({ id: "i9", title: "Test fresh idea" })] };
      await advance(SAVINGS_POLL_MS);
      await screen.findByTestId("savings-idea-i9");
      expect(screen.queryByText(MSG.runningBanner)).toBeNull();
      expect(server.reads).toBe(readsBefore + 1);

      await advance(SAVINGS_POLL_MS * 4);
      expect(server.reads).toBe(readsBefore + 1);
    });
  });

  it("does not ask while the screen is hidden", async () => {
    await withFakeTimers(async () => {
      const server = startSavingsServer(RUNNING);
      await renderScreen(<SavingsScreen />);
      await screen.findByText(MSG.runningBanner);
      await act(async () => {
        mockIsFocused = false;
        mockFocusListeners.forEach((listener) => listener());
      });
      const reads = server.reads;
      await advance(SAVINGS_POLL_MS * 3);
      // Let any read that did go out answer before counting.
      await advance(0);
      expect(server.reads).toBe(reads);
    });
  });

  it("never asks again when no run is going", async () => {
    await withFakeTimers(async () => {
      const server = startSavingsServer(FINISHED);
      await renderScreen(<SavingsScreen />);
      await screen.findByTestId("savings-body");
      const reads = server.reads;
      await advance(SAVINGS_POLL_MS * 3);
      expect(server.reads).toBe(reads);
    });
  });
});

describe("announcing that research finished", () => {
  it("says so once, politely, with how many ideas are open, when a run it saw going ends", async () => {
    await withFakeTimers(async () => {
      const server = startSavingsServer(RUNNING);
      await renderScreen(<SavingsScreen />);
      await screen.findByText(MSG.runningBanner);
      expect(politeAnnouncements().filter((words) => words.startsWith("Research finished"))).toEqual([]);

      server.overview = { ...server.overview, ...FINISHED, ideas: [...server.overview.ideas, anIdea({ id: "i3", title: "Test idea 3" })] };
      await advance(SAVINGS_POLL_MS);
      await screen.findByTestId("savings-idea-i3");
      expect(politeAnnouncements().filter((words) => words.startsWith("Research finished"))).toEqual([MESSAGES.finished(3)]);

      const readsBefore = server.reads;
      await act(async () => {
        void screen.getByTestId("savings-screen").props.refreshControl.props.onRefresh();
      });
      await advance(100);
      expect(server.reads).toBe(readsBefore + 1);
      expect(politeAnnouncements().filter((words) => words.startsWith("Research finished"))).toHaveLength(1);
    });
  });

  it("says nothing on opening a screen with no run going", async () => {
    startSavingsServer(FINISHED);
    await renderScreen(<SavingsScreen />);
    await screen.findByTestId("savings-body");
    expect(politeAnnouncements().filter((words) => words.startsWith("Research finished"))).toEqual([]);
  });

  it("says nothing on coming back to a screen whose figures are already kept", async () => {
    startSavingsServer(FINISHED);
    await renderScreen(<SavingsScreen />);
    await screen.findByTestId("savings-body");
    await screen.unmount();
    jest.clearAllMocks();
    await renderScreen(<SavingsScreen />);
    expect(screen.getByTestId("savings-body")).toBeTruthy();
    expect(politeAnnouncements().filter((words) => words.startsWith("Research finished"))).toEqual([]);
  });

  it("leaves a failed run to the failure notice instead of saying it finished", async () => {
    await withFakeTimers(async () => {
      const server = startSavingsServer(RUNNING);
      await renderScreen(<SavingsScreen />);
      await screen.findByText(MSG.runningBanner);
      server.overview = {
        ...server.overview, ...FINISHED,
        latest_run: { id: "r1", trigger: "manual", status: "failed", started_at: "2026-11-27T12:00:00", finished_at: null, error_type: "refusal", ideas_found: 0 },
      };
      await advance(SAVINGS_POLL_MS);
      await screen.findByText(MSG.lastRunFailed);
      expect(politeAnnouncements().filter((words) => words.startsWith("Research finished"))).toEqual([]);
      expect(politeAnnouncements()).toContain(MSG.lastRunFailed);
    });
  });
});
