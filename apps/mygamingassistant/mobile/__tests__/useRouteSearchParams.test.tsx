import { act, renderHook } from "@testing-library/react-native";
import { useLocalSearchParams, useNavigation, useRoute, useRouter } from "expo-router";
import { useRouteSearchParams } from "../src/lib/wowPlatform/useRouteSearchParams";

jest.mock("expo-router", () => ({ useLocalSearchParams: jest.fn(), useNavigation: jest.fn(), useRoute: jest.fn(), useRouter: jest.fn() }));
const dispatch = jest.fn();

/** What the router has applied to the route, and what the screen last drew of it (which can be behind). expo-router builds a new params object on every render. */
let applied: Record<string, string | undefined>;
let drawn: Record<string, string | undefined>;

const setParams = (patch: Record<string, string | undefined>) => {
  applied = { ...applied, ...patch };
};
/** The screen draws the route as it is now, or as it was after the first `upTo` writes. */
const draw = (state = applied) => {
  drawn = { ...state };
};

beforeEach(() => {
  applied = { class: "mage", b: "0" };
  drawn = { ...applied };
  jest.mocked(useLocalSearchParams).mockImplementation(() => ({ ...drawn }));
  jest.mocked(useRouter).mockReturnValue({ setParams } as never);
  jest.mocked(useNavigation).mockReturnValue({ dispatch } as never);
  jest.mocked(useRoute).mockReturnValue({ name: "wow-forever/trainers/[subject]" } as never);
  dispatch.mockClear();
});

const append = (value: string) => (prev: URLSearchParams) => new URLSearchParams({ class: prev.get("class") ?? "", b: `${prev.get("b")}${value}` });

describe("useRouteSearchParams", () => {
  it("starts each write from the newest one, however many times the screen renders between them", async () => {
    const { result, rerender } = await renderHook(() => useRouteSearchParams());
    await act(async () => {
      result.current[1](append("1"), { replace: true });
    });
    // Renders that aren't the write's: a new params object each, the old query.
    await rerender({});
    await rerender({});
    await act(async () => {
      result.current[1](append("2"), { replace: true });
    });
    await rerender({});
    await act(async () => {
      result.current[1](append("3"), { replace: true });
    });
    expect(applied.b).toBe("0123");
    draw();
    await rerender({});
    expect(result.current[0].get("b")).toBe("0123");
    await act(async () => {
      result.current[1](append("4"), { replace: true });
    });
    expect(applied.b).toBe("01234");
  });

  it("keeps the writes a render hasn't caught up to when it shows only the first", async () => {
    const { result, rerender } = await renderHook(() => useRouteSearchParams());
    await act(async () => {
      result.current[1](append("1"), { replace: true });
      result.current[1](append("2"), { replace: true });
    });
    draw({ class: "mage", b: "01" });
    await rerender({});
    await act(async () => {
      result.current[1](append("3"), { replace: true });
    });
    expect(applied.b).toBe("0123");
  });

  it("follows the route once a change came from elsewhere", async () => {
    const { result, rerender } = await renderHook(() => useRouteSearchParams());
    await act(async () => {
      result.current[1](append("1"), { replace: true });
    });
    drawn = { class: "mage", b: "9" };
    await rerender({});
    await act(async () => {
      result.current[1](append("x"), { replace: true });
    });
    expect(applied.b).toBe("9x");
  });

  it("writes only the keys it changed, so a copy that has drawn an old query doesn't put it back", async () => {
    const first = await renderHook(() => useRouteSearchParams());
    const second = await renderHook(() => useRouteSearchParams());
    await act(async () => {
      first.result.current[1](append("1"), { replace: true });
    });
    await act(async () => {
      second.result.current[1]((prev) => new URLSearchParams([...prev.entries(), ["tree", "2"]]), { replace: true });
    });
    expect(applied).toMatchObject({ b: "01", tree: "2" });
  });

  it("drops a key the update removed, and sends nothing when nothing changed", async () => {
    applied = { class: "mage", b: "0", tree: "1" };
    draw();
    const spy = jest.fn(setParams);
    jest.mocked(useRouter).mockReturnValue({ setParams: spy } as never);
    const { result } = await renderHook(() => useRouteSearchParams());
    await act(async () => {
      result.current[1]((prev) => new URLSearchParams(prev), { replace: true });
    });
    expect(spy).not.toHaveBeenCalled();
    await act(async () => {
      result.current[1]((prev) => new URLSearchParams([...prev.entries()].filter(([key]) => key !== "tree")), { replace: true });
    });
    expect(applied.tree).toBeUndefined();
    expect(applied.b).toBe("0");
  });

  it("pushes the route again with the new query for a change that adds to Back's history, and writes nothing in place", async () => {
    const { result } = await renderHook(() => useRouteSearchParams());
    await act(async () => {
      result.current[1]((prev) => new URLSearchParams([...prev.entries(), ["trainer", "5"]]));
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "PUSH", payload: { name: "wow-forever/trainers/[subject]", params: { class: "mage", b: "0", trainer: "5" } } });
    expect(applied).toEqual({ class: "mage", b: "0" });
    await act(async () => {
      result.current[1]((prev) => new URLSearchParams(prev));
    });
    expect(dispatch).toHaveBeenCalledTimes(1);
  });

  it("keeps every value of a repeated key when it pushes", async () => {
    const { result } = await renderHook(() => useRouteSearchParams());
    await act(async () => {
      result.current[1]((prev) => new URLSearchParams([...prev.entries(), ["tag", "a"], ["tag", "b"]]));
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "PUSH", payload: { name: "wow-forever/trainers/[subject]", params: { class: "mage", b: "0", tag: ["a", "b"] } } });
  });
});
