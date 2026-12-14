/** The hook that feeds every "have it" tick: its clock stops auto ticks when the saved bags go stale. */
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useOwnedItems } from "@mygamingassistant/api-client/wow/hooks/useOwnedItems";
import { ownershipOf } from "@mygamingassistant/api-client/wow/lib/owned/ownershipOf";
import { ownershipStatus } from "@mygamingassistant/api-client/wow/lib/owned/ownershipStatus";
import { supplyAutoPacked } from "@mygamingassistant/api-client/wow/lib/owned/supplyAutoPacked";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 14);

const selected = vi.hoisted(() => ({ character: undefined as unknown }));
vi.mock("@mygamingassistant/api-client/wow/hooks/usePlayerSettings", () => ({ usePlayerSettings: () => [{ classId: "warlock" }] }));
vi.mock("@mygamingassistant/api-client/wow/hooks/useSelectedCharacter", () => ({
  useSelectedCharacter: () => ({ slug: "testy-tester", name: "Testy Tester", character: selected.character }),
}));
vi.mock("@mygamingassistant/api-client/wow/hooks/useAdvisorUploads", () => ({
  useAdvisorUploads: () => [
    {
      bags: {
        "testy tester": {
          character: "Testy Tester",
          savedAt: NOW - 24 * HOUR + 30_000,
          items: { "13446": { bags: 3, bank: 0, mail: 0, auctions: 0, unbound: 3 } },
        },
      },
      log: null,
    },
  ],
}));

afterEach(() => {
  vi.useRealTimers();
  selected.character = undefined;
});

describe("useOwnedItems", () => {
  it("stops counting a reading as current once its day is up, while the page stays open", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const { result } = renderHook(() => useOwnedItems("warlock"));
    expect(result.current.bagsStale).toBe(false);
    expect(supplyAutoPacked(ownershipOf(result.current, 13446), result.current)).toBe(true);
    act(() => vi.advanceTimersByTime(120_000));
    expect(result.current.bagsStale).toBe(true);
    expect(supplyAutoPacked(ownershipOf(result.current, 13446), result.current)).toBe(false);
  });

  it("doesn't call anything missing until Blizzard has sent the worn gear", () => {
    const { result, rerender } = renderHook(() => useOwnedItems("warlock"));
    expect(result.current.wornKnown).toBe(false);
    expect(ownershipStatus(result.current, 424242)).toBe("unknown");
    selected.character = { items: [{ item_id: 20534 }] };
    rerender();
    expect(result.current.wornKnown).toBe(true);
    expect(ownershipStatus(result.current, 20534)).toBe("equipped");
    expect(ownershipStatus(result.current, 424242)).toBe("missing");
  });
});
