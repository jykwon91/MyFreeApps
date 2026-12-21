import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SuggestionBody from "../SuggestionBody";

const base = { clarifyingQuestion: null, proposal: null, rationale: null };

describe("SuggestionBody with no proposal", () => {
  it("says it is working only while a generation is in flight", () => {
    render(<SuggestionBody {...base} isPending />);
    expect(screen.getByText(/working on a suggestion/i)).toBeInTheDocument();
  });

  it("shows a 'no suggestion yet' state with Regenerate instead of a spinner line forever", async () => {
    const onRegenerate = vi.fn();
    render(<SuggestionBody {...base} isPending={false} onRegenerate={onRegenerate} />);
    expect(screen.queryByText(/working on a suggestion/i)).not.toBeInTheDocument();
    expect(screen.getByText(/no suggestion yet/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Regenerate" }));
    expect(onRegenerate).toHaveBeenCalledTimes(1);
  });
});
