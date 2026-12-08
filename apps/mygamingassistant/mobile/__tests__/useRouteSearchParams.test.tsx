import { act, renderHook } from "@testing-library/react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRouteSearchParams } from "../src/lib/wowPlatform/useRouteSearchParams";

jest.mock("expo-router", () => ({ useLocalSearchParams: jest.fn(), useRouter: jest.fn() }));

const setParams = jest.fn();

beforeEach(() => {
  setParams.mockReset();
  jest.mocked(useRouter).mockReturnValue({ setParams } as never);
  jest.mocked(useLocalSearchParams).mockReturnValue({ b: "0" });
});

function append(value: string) {
  return (prev: URLSearchParams) => new URLSearchParams({ b: `${prev.get("b")}${value}` });
}

describe("useRouteSearchParams", () => {
  it("starts each update from the newest write when the route renders the writes late and in turn", async () => {
    const { result, rerender } = await renderHook(() => useRouteSearchParams());
    await act(async () => {
      result.current[1](append("1"), { replace: true });
      result.current[1](append("2"), { replace: true });
    });
    // The route renders the first write, then the second.
    jest.mocked(useLocalSearchParams).mockReturnValue({ b: "01" });
    await rerender({});
    await act(async () => {
      result.current[1](append("3"), { replace: true });
    });
    expect(setParams).toHaveBeenLastCalledWith({ b: "0123" });
    jest.mocked(useLocalSearchParams).mockReturnValue({ b: "012" });
    await rerender({});
    jest.mocked(useLocalSearchParams).mockReturnValue({ b: "0123" });
    await rerender({});
    await act(async () => {
      result.current[1](append("4"), { replace: true });
    });
    expect(setParams).toHaveBeenLastCalledWith({ b: "01234" });
  });

  it("follows the route again after a change that did not come from a write", async () => {
    const { result, rerender } = await renderHook(() => useRouteSearchParams());
    await act(async () => {
      result.current[1](append("1"), { replace: true });
    });
    jest.mocked(useLocalSearchParams).mockReturnValue({ b: "01" });
    await rerender({});
    jest.mocked(useLocalSearchParams).mockReturnValue({ b: "9" });
    await rerender({});
    await act(async () => {
      result.current[1](append("x"), { replace: true });
    });
    expect(setParams).toHaveBeenLastCalledWith({ b: "9x" });
  });
});
