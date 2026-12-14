import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AuctionBisBadge from "@/games/wow-forever/components/auctionHouse/AuctionBisBadge";
import AuctionUpgradeCell from "@/games/wow-forever/components/auctionHouse/AuctionUpgradeCell";

const NEEDS = "Needs Engineering 225";

describe("the profession requirement on Auction House rows", () => {
  it("replaces the verdict for a character without the skill", () => {
    render(<AuctionUpgradeCell upgrade={{ kind: "needs-skill", needs: NEEDS }} />);
    expect(screen.getByTestId("auction-upgrade-cell")).toHaveTextContent(NEEDS);
  });

  it("is a badge beside the verdict and the top pick when professions aren't known", () => {
    const { rerender } = render(<AuctionUpgradeCell upgrade={{ kind: "slot-empty", needs: NEEDS }} />);
    expect(screen.getByTestId("requirement-badge")).toHaveTextContent(NEEDS);
    rerender(<AuctionBisBadge pick={{ rank: 1, slot: "Back", needs: NEEDS }} />);
    expect(screen.getByTestId("requirement-badge")).toHaveTextContent(NEEDS);
    rerender(<AuctionBisBadge pick={{ rank: 1, slot: "Back", needs: null }} />);
    expect(screen.queryByTestId("requirement-badge")).toBeNull();
  });
});
