import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useSelectedCharacter } from "@mygamingassistant/api-client/wow/hooks/useSelectedCharacter";
import { baseApi } from "@platform/core/store/baseApi";
import { serve } from "@platform/mobile/test-support/fakeServer";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { store } from "../src/lib/store";
import { testCharacter } from "../test-support/wowCharacterFixtures";
import { selectTestCharacter } from "../test-support/wowAdvisorHarness";

jest.mock("react-native-safe-area-context", () => jest.requireActual("react-native-safe-area-context/jest/mock").default);

const FIRST = "GET /wow/characters/test-character";
const SECOND = "GET /wow/characters/other-character";
const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
const useBoth = () => ({ selected: useSelectedCharacter(), settings: usePlayerSettings() });

/** A request the test answers when it chooses. */
function held<T>(answer: T) {
  let release: () => void = () => undefined;
  const wait = new Promise<void>((resolve) => (release = resolve));
  return { release, route: async () => (await wait, { status: 200, data: answer }) };
}

beforeEach(() => {
  store.dispatch(baseApi.util.resetApiState());
});

describe("whether the selected character is still being asked for", () => {
  it("is false with nobody selected", async () => {
    serve({});
    const { result } = await renderHook(useBoth, { wrapper });
    expect(result.current.selected.isLoading).toBe(false);
  });

  it("is true until the first answer, then false with the character", async () => {
    selectTestCharacter();
    const first = held(testCharacter());
    serve({ [FIRST]: first.route });
    const { result } = await renderHook(useBoth, { wrapper });
    expect(result.current.selected.isLoading).toBe(true);
    await act(async () => first.release());
    await waitFor(() => expect(result.current.selected.character?.slug).toBe("test-character"));
    expect(result.current.selected.isLoading).toBe(false);
  });

  it("is true again when another character is chosen, though the previous one's answer is still held, and false once the new one answers", async () => {
    selectTestCharacter();
    const other = held(testCharacter({ slug: "other-character", surname: "Other" }));
    serve({ [FIRST]: () => ({ status: 200, data: testCharacter() }), [SECOND]: other.route });
    const { result } = await renderHook(useBoth, { wrapper });
    await waitFor(() => expect(result.current.selected.character?.slug).toBe("test-character"));
    await act(async () => result.current.settings[1]({ characterSlug: "other-character" }));
    await waitFor(() => expect(result.current.selected.isLoading).toBe(true));
    expect(result.current.selected.character).toBeUndefined();
    await act(async () => other.release());
    await waitFor(() => expect(result.current.selected.character?.slug).toBe("other-character"));
    expect(result.current.selected.isLoading).toBe(false);
  });

  it("is false when the request fails, so nothing waits on a character that never comes", async () => {
    selectTestCharacter();
    serve({ [FIRST]: () => ({ status: 500, data: { detail: "no" } }) });
    const { result } = await renderHook(useBoth, { wrapper });
    await waitFor(() => expect(result.current.selected.isLoading).toBe(false));
    expect(result.current.selected.character).toBeUndefined();
  });
});
