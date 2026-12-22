/** The farm page when its data can't load: it says so, and Try again loads it again in place (it used to reload the whole page). */
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { loadFarmData } from "@mygamingassistant/api-client/wow/lib/farm/loadFarmData";
import WowFarmMaterialsPage from "@/games/wow-forever/pages/WowFarmMaterialsPage";
import { store } from "@/lib/store";

vi.mock("@mygamingassistant/api-client/wow/lib/farm/loadFarmData", () => ({ loadFarmData: vi.fn() }));

const load = vi.mocked(loadFarmData);

beforeEach(() => load.mockReset());

describe("the farm materials page's load", () => {
  it("says the drop data didn't load, and tries again in place", async () => {
    load.mockRejectedValueOnce(new Error("no file"));
    load.mockReturnValueOnce(new Promise(() => undefined));
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={["/wow-forever/recipes/farm?r=tailoring%3A18458"]}>
          <WowFarmMaterialsPage />
        </MemoryRouter>
      </Provider>,
    );
    expect(await screen.findByText(FARM_TEXT.loadError)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: /try again/i }));
    expect(load).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole("button", { name: /retrying/i })).toBeInTheDocument();
  });
});
