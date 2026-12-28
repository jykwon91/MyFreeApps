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

  it("scrolls only its own highlighted block when another preview is on the page", () => {
    render(
      <>
        <section data-testid="other">
          <MarkdownPreview source={"- Led the other team"} highlightText={null} />
        </section>
        <section data-testid="mine">
          <MarkdownPreview source={SOURCE} highlightText="Cut costs" />
        </section>
      </>,
    );

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("mine").contains(scrolledElement())).toBe(true);
  });

  it("scrolls to a highlighted heading", () => {
    render(<MarkdownPreview source={SOURCE} highlightText="Experience" />);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrolledElement().tagName).toBe("H2");
  });

  it("scrolls to a highlighted paragraph", () => {
    render(<MarkdownPreview source={["## Summary", "Seasoned engineer with deep range"].join("\n")} highlightText="Seasoned engineer" />);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrolledElement().tagName).toBe("P");
  });

  it("does not scroll again when it re-renders with the same highlight", () => {
    const { rerender } = render(<MarkdownPreview source={SOURCE} highlightText="Cut costs" />);
    rerender(<MarkdownPreview source={SOURCE} highlightText="Cut costs" />);
    rerender(<MarkdownPreview source={SOURCE + "\n- Added later"} highlightText="Cut costs" />);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });
});
