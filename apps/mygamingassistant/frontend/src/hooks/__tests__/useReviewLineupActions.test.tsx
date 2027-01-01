import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Lineup } from "@mygamingassistant/api-client/types/game";
import { useReviewLineupActions } from "../useReviewLineupActions";

const m = vi.hoisted(() => ({
  accept: vi.fn(),
  hide: vi.fn(),
  reclassify: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("@platform/ui", () => ({
  showError: m.showError,
  showSuccess: m.showSuccess,
  extractErrorMessage: (e: unknown) => `extracted:${String(e)}`,
}));
vi.mock("@mygamingassistant/api-client/store/lineupsApi", () => ({
  useAcceptLineupMutation: () => [m.accept, { isLoading: false }],
  useHideLineupMutation: () => [m.hide, { isLoading: false }],
  useReclassifyLineupMutation: () => [m.reclassify, { isLoading: false }],
}));

const LINEUP = { id: "l1", title: "T" } as Lineup;
const FIELDS = {
  game_id: "", map_id: "", target_zone_id: "t", stand_zone_id: "s", side: "any",
  utility_type_id: "u", title: "", notes: "", aim_anchor_x: "", aim_anchor_y: "",
  stand_anchor_x: "", stand_anchor_y: "", target_anchor_x: "", target_anchor_y: "",
  setup_seconds: "",
};

function setup() {
  const onReclassified = vi.fn();
  const onHidden = vi.fn();
  const { result } = renderHook(() => useReviewLineupActions(LINEUP, { onReclassified, onHidden }));
  return { result, onReclassified, onHidden };
}

const resolves = (v: unknown = {}) => ({ unwrap: () => Promise.resolve(v) });
const rejects = (e: unknown = "boom") => ({ unwrap: () => Promise.reject(e) });

describe("useReviewLineupActions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("accept: sends the body for this lineup and toasts success", async () => {
    m.accept.mockReturnValue(resolves());
    const { result } = setup();
    await act(() => result.current.handleAccept(FIELDS));
    expect(m.accept).toHaveBeenCalledWith({
      id: "l1",
      body: { target_zone_id: "t", stand_zone_id: "s", side: "any", utility_type_id: "u" },
    });
    expect(m.showSuccess).toHaveBeenCalledWith("Lineup accepted.");
    expect(m.showError).not.toHaveBeenCalled();
  });

  it("accept: toasts the extracted error message on failure", async () => {
    m.accept.mockReturnValue(rejects("nope"));
    const { result } = setup();
    await act(() => result.current.handleAccept(FIELDS));
    expect(m.showError).toHaveBeenCalledWith("extracted:nope");
    expect(m.showSuccess).not.toHaveBeenCalled();
  });

  it("hide: toasts success and only then calls onHidden", async () => {
    m.hide.mockReturnValue(resolves());
    const { result, onHidden } = setup();
    await act(() => result.current.handleHide());
    expect(m.hide).toHaveBeenCalledWith("l1");
    expect(m.showSuccess).toHaveBeenCalledWith("Lineup hidden.");
    expect(onHidden).toHaveBeenCalledTimes(1);
    expect(m.showSuccess.mock.invocationCallOrder[0]).toBeLessThan(onHidden.mock.invocationCallOrder[0]);
  });

  it("hide: toasts failure and never calls onHidden", async () => {
    m.hide.mockReturnValue(rejects());
    const { result, onHidden } = setup();
    await act(() => result.current.handleHide());
    expect(m.showError).toHaveBeenCalledWith("Failed to hide lineup.");
    expect(onHidden).not.toHaveBeenCalled();
    expect(m.showSuccess).not.toHaveBeenCalled();
  });

  it("re-classify: hands the new suggestions over, then toasts success", async () => {
    m.reclassify.mockReturnValue(
      resolves({
        success: true,
        suggested_game_id: "g",
        suggested_map_id: "m",
        suggested_target_zone_id: "t2",
        suggested_stand_zone_id: "s2",
        suggested_side: "side_b",
        suggested_utility_type_id: "u2",
        aim_anchor_x: 0.5,
        aim_anchor_y: 0.25,
        confidence: 0.9,
        reasoning: "r",
        error_codes: [],
      }),
    );
    const { result, onReclassified } = setup();
    await act(() => result.current.handleReclassify());
    expect(onReclassified).toHaveBeenCalledWith(
      expect.objectContaining({
        game_id: "g", map_id: "m", target_zone_id: "t2", stand_zone_id: "s2",
        side: "side_b", utility_type_id: "u2", aim_anchor_x: "0.5", aim_anchor_y: "0.25",
      }),
    );
    expect(m.showSuccess).toHaveBeenCalledWith("Re-classified.");
    expect(onReclassified.mock.invocationCallOrder[0]).toBeLessThan(m.showSuccess.mock.invocationCallOrder[0]);
  });

  it("re-classify: reports the classifier's error codes without touching the form", async () => {
    m.reclassify.mockReturnValue(resolves({ success: false, error_codes: ["a", "b"] }));
    const { result, onReclassified } = setup();
    await act(() => result.current.handleReclassify());
    expect(m.showError).toHaveBeenCalledWith("Classification failed: a, b");
    expect(onReclassified).not.toHaveBeenCalled();
  });

  it("re-classify: falls back to 'unknown error' with no codes", async () => {
    m.reclassify.mockReturnValue(resolves({ success: false, error_codes: [] }));
    const { result } = setup();
    await act(() => result.current.handleReclassify());
    expect(m.showError).toHaveBeenCalledWith("Classification failed: unknown error");
  });

  it("re-classify: toasts when the request itself fails", async () => {
    m.reclassify.mockReturnValue(rejects());
    const { result, onReclassified } = setup();
    await act(() => result.current.handleReclassify());
    expect(m.showError).toHaveBeenCalledWith("Re-classify request failed.");
    expect(onReclassified).not.toHaveBeenCalled();
  });
});
