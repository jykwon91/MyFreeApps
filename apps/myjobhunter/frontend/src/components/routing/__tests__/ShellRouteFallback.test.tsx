import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import ShellRouteFallback from "../ShellRouteFallback";

describe("ShellRouteFallback", () => {
  it("announces loading and shows a heading block plus content blocks", () => {
    const { container } = render(<ShellRouteFallback />);
    expect(screen.getByLabelText("Loading page…")).toHaveAttribute("aria-busy", "true");
    expect(container.querySelectorAll(".h-24")).toHaveLength(3);
    expect(container.textContent).not.toMatch(/loading\.\.\./i);
  });
});
