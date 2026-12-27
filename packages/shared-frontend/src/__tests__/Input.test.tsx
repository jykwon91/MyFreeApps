import { createRef } from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Input from "../components/ui/Input";

describe("Input", () => {
  it("carries the shared field styling", () => {
    render(<Input aria-label="City" />);
    expect(screen.getByLabelText("City")).toHaveClass(
      "w-full", "px-3", "py-2", "border", "border-input", "rounded-md", "bg-background", "text-foreground",
    );
  });

  it("has a 44px touch target and a visible focus ring", () => {
    render(<Input aria-label="City" />);
    expect(screen.getByLabelText("City")).toHaveClass(
      "min-h-[44px]", "focus-visible:outline-none", "focus-visible:ring-2", "focus-visible:ring-primary",
    );
  });

  it("lets a caller override a base class", () => {
    render(<Input aria-label="City" className="px-1" />);
    const input = screen.getByLabelText("City");
    expect(input).toHaveClass("px-1");
    expect(input).not.toHaveClass("px-3");
  });

  it("passes native props through and forwards the ref", async () => {
    const onChange = vi.fn();
    const ref = createRef<HTMLInputElement>();
    render(<Input aria-label="Salary" type="number" min={0} onChange={onChange} ref={ref} />);
    const input = screen.getByLabelText("Salary");
    expect(input).toHaveAttribute("type", "number");
    expect(input).toHaveAttribute("min", "0");
    expect(ref.current).toBe(input);
    await userEvent.type(input, "5");
    expect(onChange).toHaveBeenCalled();
  });
});
