import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ShellRouteFallback from "@/components/routing/ShellRouteFallback";

describe("ShellRouteFallback", () => {
  it("is a busy status skeleton with no loading text", () => {
    const { container } = render(<ShellRouteFallback />);
    const status = screen.getByRole("status");
    expect(status.getAttribute("aria-busy")).toBe("true");
    expect(container.textContent).toBe("");
    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(1);
  });
});
