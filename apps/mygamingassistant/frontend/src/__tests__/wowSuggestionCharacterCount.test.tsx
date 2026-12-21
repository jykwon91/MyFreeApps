import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SuggestionCharacterCount from "@/games/wow-forever/components/featureRequests/SuggestionCharacterCount";

describe("SuggestionCharacterCount", () => {
  it("shows how much of the idea box is used from the first character, out of its limit", () => {
    const { rerender } = render(<SuggestionCharacterCount id="count" length={0} />);
    expect(screen.getByText("0 / 1000")).toBeTruthy();
    rerender(<SuggestionCharacterCount id="count" length={42} />);
    expect(screen.getByText("42 / 1000")).toBeTruthy();
  });

  it("counts the answer to a clarifying question against its own, shorter limit", () => {
    render(<SuggestionCharacterCount id="count" length={3} max={500} />);
    expect(screen.getByText("3 / 500")).toBeTruthy();
  });
});
