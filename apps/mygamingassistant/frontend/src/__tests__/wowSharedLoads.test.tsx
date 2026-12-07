/** The shared data hooks retry in place (the phone can't reload the app) and the quest list waits for both its files. */
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const loaders = vi.hoisted(() => ({
  loadQuestIndex: vi.fn(),
  loadQuestSeen: vi.fn(),
  loadRares: vi.fn(),
  loadLibrary: vi.fn(),
}));

vi.mock("@mygamingassistant/api-client/wow/lib/quests/loadQuestIndex", () => ({ loadQuestIndex: loaders.loadQuestIndex }));
vi.mock("@mygamingassistant/api-client/wow/lib/quests/loadQuestSeen", () => ({ loadQuestSeen: loaders.loadQuestSeen }));
vi.mock("@mygamingassistant/api-client/wow/lib/rares/loadRares", () => ({ loadRares: loaders.loadRares }));
vi.mock("@mygamingassistant/api-client/wow/lib/library/loadLibrary", () => ({ loadLibrary: loaders.loadLibrary }));

import { useLibrary } from "@mygamingassistant/api-client/wow/hooks/useLibrary";
import { useQuestIndex } from "@mygamingassistant/api-client/wow/hooks/useQuestIndex";
import { useRares } from "@mygamingassistant/api-client/wow/hooks/useRares";

const INDEX = { entries: [], zones: [], counts: { seenInGame: 2 } };
const SEEN = { quests: { "7": 1, "9": 1 } };

beforeEach(() => Object.values(loaders).forEach((fn) => fn.mockReset()));

describe("useQuestIndex", () => {
  it("is loading until the seen file is in too, then hands over both", async () => {
    let finishSeen: (file: unknown) => void = () => undefined;
    loaders.loadQuestIndex.mockResolvedValue(INDEX);
    loaders.loadQuestSeen.mockReturnValue(new Promise((resolve) => (finishSeen = resolve)));
    const { result } = renderHook(() => useQuestIndex());
    await act(async () => undefined);
    expect(result.current.status).toBe("loading");
    await act(async () => finishSeen(SEEN));
    expect(result.current.status).toBe("ready");
    if (result.current.status !== "ready") return;
    expect(result.current.data.index).toBe(INDEX);
    expect([...result.current.data.seenIds]).toEqual([7, 9]);
  });

  it("fails when the seen file fails, instead of showing an empty Seen list", async () => {
    loaders.loadQuestIndex.mockResolvedValue(INDEX);
    loaders.loadQuestSeen.mockRejectedValue(new Error("chunk"));
    const { result } = renderHook(() => useQuestIndex());
    await waitFor(() => expect(result.current.status).toBe("error"));
  });

  it("runs both loaders again on retry", async () => {
    loaders.loadQuestIndex.mockRejectedValueOnce(new Error("chunk")).mockResolvedValue(INDEX);
    loaders.loadQuestSeen.mockResolvedValue(SEEN);
    const { result } = renderHook(() => useQuestIndex());
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(loaders.loadQuestIndex).toHaveBeenCalledTimes(1);
    expect(loaders.loadQuestSeen).toHaveBeenCalledTimes(1);
    if (result.current.status !== "error") return;
    act(() => result.current.status === "error" && result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(loaders.loadQuestIndex).toHaveBeenCalledTimes(2);
    expect(loaders.loadQuestSeen).toHaveBeenCalledTimes(2);
  });
});

describe("useRares", () => {
  it("stays idle until it is wanted, then loads and keeps the data", async () => {
    loaders.loadRares.mockResolvedValue({ rares: [], zones: [] });
    const { result, rerender } = renderHook(({ wanted }) => useRares(wanted), { initialProps: { wanted: false } });
    expect(result.current.status).toBe("idle");
    expect(loaders.loadRares).not.toHaveBeenCalled();
    rerender({ wanted: true });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    rerender({ wanted: false });
    expect(result.current.status).toBe("ready");
  });

  it("runs the loader again on retry", async () => {
    loaders.loadRares.mockRejectedValueOnce(new Error("chunk")).mockResolvedValue({ rares: [], zones: [] });
    const { result } = renderHook(() => useRares());
    await waitFor(() => expect(result.current.status).toBe("error"));
    act(() => result.current.status === "error" && result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(loaders.loadRares).toHaveBeenCalledTimes(2);
  });
});

describe("useLibrary", () => {
  it("runs the loader again on retry", async () => {
    loaders.loadLibrary.mockRejectedValueOnce(new Error("chunk")).mockResolvedValue({ books: [], cards: [], quests: [] });
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.status).toBe("error"));
    act(() => result.current.status === "error" && result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(loaders.loadLibrary).toHaveBeenCalledTimes(2);
  });
});
