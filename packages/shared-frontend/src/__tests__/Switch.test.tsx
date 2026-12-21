import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import Switch from "../components/ui/Switch";

describe("Switch", () => {
  it("reports its state to assistive tech and asks for the opposite on a press", () => {
    const onCheckedChange = vi.fn();
    const { rerender } = render(<Switch aria-label="Send automatically" checked={false} onCheckedChange={onCheckedChange} />);

    const control = screen.getByRole("switch", { name: "Send automatically" });
    expect(control).toHaveAttribute("aria-checked", "false");
    fireEvent.click(control);
    expect(onCheckedChange).toHaveBeenLastCalledWith(true);

    rerender(<Switch aria-label="Send automatically" checked onCheckedChange={onCheckedChange} />);
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("switch"));
    expect(onCheckedChange).toHaveBeenLastCalledWith(false);
  });

  it("while saving it is disabled and busy, keeps its state, and can't be pressed again", () => {
    const onCheckedChange = vi.fn();
    render(<Switch aria-label="Send automatically" checked={false} isLoading onCheckedChange={onCheckedChange} />);

    const control = screen.getByRole("switch");
    expect(control).toHaveAttribute("aria-disabled", "true");
    expect(control).toHaveAttribute("aria-busy", "true");
    expect(control).toHaveAttribute("aria-checked", "false");
    fireEvent.click(control);
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it("a disabled switch ignores presses", () => {
    const onCheckedChange = vi.fn();
    render(<Switch aria-label="Send automatically" checked disabled onCheckedChange={onCheckedChange} />);

    expect(screen.getByRole("switch")).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(screen.getByRole("switch"));

    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it("passes the label and hint associations through", () => {
    render(
      <>
        <span id="name">Send automatically</span>
        <span id="hint">Only new payments.</span>
        <Switch aria-labelledby="name" aria-describedby="hint" checked={false} onCheckedChange={() => {}} />
      </>,
    );

    const control = screen.getByRole("switch", { name: "Send automatically" });
    expect(control).toHaveAccessibleDescription("Only new payments.");
  });
});
