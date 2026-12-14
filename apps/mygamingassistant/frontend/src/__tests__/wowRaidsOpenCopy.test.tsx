import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import GearUnknownEpics from "@/games/wow-forever/components/gear/GearUnknownEpics";
import { PASSED_OVER_REASONS } from "@mygamingassistant/api-client/wow/data/builds/passedOverReasons";

describe("raid copy after raids opened on December 9", () => {
  it("never says a raid drop is passed over because raids are shut", () => {
    expect(PASSED_OVER_REASONS.raid).toBe("it's a raid drop, and this list leaves raid loot out");
  });

  it("says unknown-source epics may be raid loot, which the list leaves out", () => {
    render(<GearUnknownEpics items={[]} />);
    expect(screen.getByText(/These may drop in a raid, and this list leaves raid loot out\./)).toBeInTheDocument();
  });
});
