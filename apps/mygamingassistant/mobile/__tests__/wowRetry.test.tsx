/** "Try again" for the races, Hunter pets and crafting data loads it again in place: the phone can't restart itself. */
import { loadCraftingData } from "@mygamingassistant/api-client/wow/crafting/loadCraftingData";
import { loadCraftingRecipeFile } from "@mygamingassistant/api-client/wow/crafting/loadCraftingRecipeFile";
import { useCraftingData } from "@mygamingassistant/api-client/wow/hooks/useCraftingData";
import { useCraftingRecipes } from "@mygamingassistant/api-client/wow/hooks/useCraftingRecipes";
import { useHunterPets } from "@mygamingassistant/api-client/wow/hooks/useHunterPets";
import { useRaces } from "@mygamingassistant/api-client/wow/hooks/useRaces";
import { loadHunterPets } from "@mygamingassistant/api-client/wow/lib/hunterPets/loadHunterPets";
import { loadRaces } from "@mygamingassistant/api-client/wow/lib/races/loadRaces";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import "../src/lib/store";

jest.mock("@mygamingassistant/api-client/wow/crafting/loadCraftingData", () => ({ loadCraftingData: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/crafting/loadCraftingRecipeFile", () => ({ loadCraftingRecipeFile: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/lib/races/loadRaces", () => ({ loadRaces: jest.fn() }));
jest.mock("@mygamingassistant/api-client/wow/lib/hunterPets/loadHunterPets", () => ({ loadHunterPets: jest.fn() }));

describe.each([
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

describe("a profession's recipes alone", () => {
  const load = jest.mocked(loadCraftingRecipeFile) as jest.Mock;

  it("loads only the recipe file, keyed by spell, and tries again in place", async () => {
    load.mockReset();
    load.mockRejectedValueOnce(new Error("no file"));
    load.mockResolvedValue({ recipes: [{ spell: 2963, yellow: 25, grey: 50 }] });
    jest.mocked(loadCraftingData).mockClear();
    const { result } = await renderHook(() => useCraftingRecipes("tailoring"));
    await waitFor(() => expect(result.current.status).toBe("error"));
    await act(async () => {
      if (result.current.status === "error") result.current.retry();
    });
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current).toMatchObject({ data: new Map([[2963, { spell: 2963, yellow: 25, grey: 50 }]]) });
    expect(load).toHaveBeenCalledWith("tailoring");
    expect(loadCraftingData).not.toHaveBeenCalled();
  });
});
