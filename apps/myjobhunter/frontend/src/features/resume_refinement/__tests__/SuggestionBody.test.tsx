import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import SuggestionBody from "../SuggestionBody";

const base = { clarifyingQuestion: null, proposal: null, rationale: null };

describe("SuggestionBody with no proposal", () => {
  it("says it is working only while a generation is in flight", () => {
    render(<SuggestionBody {...base} isPending />);
    expect(screen.getByText(/working on a suggestion/i)).toBeInTheDocument();
  });

  it("shows a 'no suggestion yet' line, not a spinner line forever, and no button of its own", () => {
    render(<SuggestionBody {...base} isPending={false} />);
    expect(screen.queryByText(/working on a suggestion/i)).not.toBeInTheDocument();
    expect(screen.getByText(/no suggestion yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
