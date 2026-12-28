import { renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import { useAppActive } from "../src/hooks/useAppActive";
import { isForeground } from "../src/utils/isForeground";

function startIn(state: string): void {
  Object.defineProperty(AppState, "currentState", { value: state, configurable: true });
}

describe("the app's foreground state", () => {
  it("counts iOS's unknown start (and no report yet) as on screen, and only those and active", () => {
    expect(isForeground("unknown")).toBe(true);
    expect(isForeground(null)).toBe(true);
    expect(isForeground("active")).toBe(true);
    expect(isForeground("background")).toBe(false);
    expect(isForeground("inactive")).toBe(false);
  });

  it("starts active when the app launches before AppState has reported", async () => {
    startIn("unknown");
    const { result } = await renderHook(() => useAppActive());
    expect(result.current).toBe(true);
  });

  it("starts inactive when launched in the background", async () => {
    startIn("background");
    const { result } = await renderHook(() => useAppActive());
    expect(result.current).toBe(false);
  });
});
