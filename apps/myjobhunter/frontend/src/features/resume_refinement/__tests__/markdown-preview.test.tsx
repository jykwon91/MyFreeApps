import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import MarkdownPreview from "../markdown-preview";

const SOURCE = ["# Jane Doe", "## Experience", "- Led the platform team", "- Led the mobile team", "- Cut costs"].join("\n");

const scrollIntoView = vi.fn();

beforeEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  scrollIntoView.mockReset();
});

function scrolledElement(): Element {
  return scrollIntoView.mock.contexts[0] as Element;
}

describe("MarkdownPreview highlight scroll", () => {
  it("scrolls the first matching block into view, not later matches", () => {
    render(<MarkdownPreview source={SOURCE} highlightText="Led the" />);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrolledElement().textContent).toContain("Led the platform team");
  });

  it("scrolls again when the highlight moves to another block", () => {
    const { rerender } = render(<MarkdownPreview source={SOURCE} highlightText="Led the platform" />);
    rerender(<MarkdownPreview source={SOURCE} highlightText="Cut costs" />);

    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    expect(scrolledElement().textContent).toContain("Led the platform team");
    expect(scrollIntoView.mock.contexts[1]).toBe(screen.getByText("Cut costs").closest("li"));
  });

  it("does not scroll when nothing is highlighted", () => {
    render(<MarkdownPreview source={SOURCE} highlightText={null} />);

    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
