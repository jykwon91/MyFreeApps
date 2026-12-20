import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GatheringNowResults from "@/games/wow-forever/components/gathering/GatheringNowResults";
import { HERBALISM_GUIDE } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringGuides";
import { loadGatheringData } from "@mygamingassistant/api-client/wow/gathering/loadGatheringData";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";

describe("Herbalism guide's gold link", () => {
  it("carries your skill to the Gold page", async () => {
    const data = await loadGatheringData(HERBALISM_GUIDE);
    render(
      <MemoryRouter>
        <GatheringNowResults guide={HERBALISM_GUIDE} data={data} skill={200} faction={FACTION.alliance} level={40} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Best herbs to sell for gold" })).toHaveAttribute("href", "/wow-forever/gold?skill=200#herbs");
  });
});
