import { act, renderHook } from "@testing-library/react-native";
import { POLL_GIVE_UP_MS, POLL_INTERVAL_MS } from "../src/constants/documents";
import { useProcessingPoll } from "../src/features/documents/useProcessingPoll";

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
}));

beforeEach(() => {
  mockIsFocused = true;
  jest.useFakeTimers();
});
afterEach(() => jest.useRealTimers());

describe("useProcessingPoll", () => {
  it("doesn't poll when nothing is being read", async () => {
    const { result } = await renderHook(() => useProcessingPoll(false));
    expect(result.current).toEqual({ pollingInterval: 0, gaveUp: false });
  });

  it("polls while something is being read, then gives up", async () => {
    const { result } = await renderHook(() => useProcessingPoll(true));
    expect(result.current.pollingInterval).toBe(POLL_INTERVAL_MS);
    await act(async () => {
      jest.advanceTimersByTime(POLL_GIVE_UP_MS);
    });
    expect(result.current).toEqual({ pollingInterval: 0, gaveUp: true });
  });

  it("stops polling when the screen isn't showing", async () => {
    const { result } = await renderHook(() => useProcessingPoll(true));
    await act(async () => {
      mockIsFocused = false;
      mockFocusListeners.forEach((listener) => listener());
    });
    expect(result.current.pollingInterval).toBe(0);
  });
});
