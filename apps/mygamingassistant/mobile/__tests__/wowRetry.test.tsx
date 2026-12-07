/** "Try again" for the item list, races, Hunter pets and crafting data loads it again in place: the phone can't restart itself. */
import { loadCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { useCraftingData } from "@mygamingassistant/api-client/wow/hooks/useCraftingData";
import { useHunterPets } from "@mygamingassistant/api-client/wow/hooks/useHunterPets";
import { useItemIndex } from "@mygamingassistant/api-client/wow/hooks/useItemIndex";
import { useRaces } from "@mygamingassistant/api-client/wow/hooks/useRaces";
import { loadHunterPets } from "@mygamingassistant/api-client/wow/lib/hunterPets/loadHunterPets";
import { loadItemIndex } from "@mygamingassistant/api-client/wow/lib/itemBrowser/loadItemIndex";
import { loadRaces } from "@mygamingassistant/api-client/wow/lib/races/loadRaces";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import "../src/lib/store";

jest.mock("@mygamingassistant/api-client/wow/crafting/loadCraftingData", () => ({ loadCraftingData: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/lib/itemBrowser/loadItemIndex", () => ({ loadItemIndex: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/lib/races/loadRaces", () => ({ loadRaces: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/lib/hunterPets/loadHunterPets", () => ({ loadHunterPets: jest.fn() }));

describe.each([
  ["item list", useItemIndex, jest.mocked(loadItemIndex) as jest.Mock],
  ["races", useRaces, jest.mocked(loadRaces) as jest.Mock],
  ["Hunter pets", useHunterPets, jest.mocked(loadHunterPets) as jest.Mock],
  ["crafting", () => useCraftingData("tailoring"), jest.mocked(loadCraftingData) as jest.Mock],
])("trying the %s data again", (_name, useData, load) => {
  it("runs the loader again, says it is retrying, then shows the data", async () => {
    let arrive: (data: object) => void = () => {};
    load.mockReset();
    load.mockRejectedValueOnce(new Error("no file"));
    load.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)));
    const { result } = await renderHook(() => useData());
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current).toMatchObject({ retrying: false });

    await act(async () => {
      if (result.current.status === "error") result.current.retry();
    });
    expect(result.current).toMatchObject({ status: "error", retrying: true });
    expect(load).toHaveBeenCalledTimes(2);

    const data = { marker: true };
    await act(async () => arrive(data));
    expect(result.current).toMatchObject({ status: "ready", data });
  });

  it("offers it again when the second try fails too", async () => {
    load.mockReset();
    load.mockRejectedValue(new Error("no file"));
    const { result } = await renderHook(() => useData());
    await waitFor(() => expect(result.current.status).toBe("error"));
    await act(async () => {
      if (result.current.status === "error") result.current.retry();
    });
    await waitFor(() => expect(result.current).toMatchObject({ status: "error", retrying: false }));
    expect(load).toHaveBeenCalledTimes(2);
  });
});
