import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import DashboardRouteFallback from "@/app/features/dashboard/DashboardRouteFallback";

describe("DashboardRouteFallback", () => {
  it("wraps the skeleton in the page's own padding so it fills the loaded page's space", () => {
    render(<DashboardRouteFallback />);
    const wrapper = screen.getByTestId("dashboard-skeleton").parentElement;
    expect(wrapper).toHaveClass("p-4", "sm:p-8");
  });
});
