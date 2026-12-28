import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CaptureBox from "@/features/capture/CaptureBox";

function renderBox(save = vi.fn(async () => true), isSaving = false) {
  const onSaved = vi.fn();
  render(<CaptureBox save={save} isSaving={isSaving} onSaved={onSaved} />);
  return { save, onSaved, field: screen.getByLabelText("What's on your mind?") };
}

describe("CaptureBox", () => {
  it("is focused, counts from zero and can't save an empty note", () => {
    const { field } = renderBox();
    expect(field).toHaveFocus();
    expect(screen.getByText("0 / 10,000")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("saves on Enter, then clears and says so", async () => {
    const { save, onSaved, field } = renderBox();
    await userEvent.type(field, "oat milk{Enter}");
    expect(save).toHaveBeenCalledWith("oat milk");
    await waitFor(() => expect(field).toHaveValue(""));
    expect(onSaved).toHaveBeenCalledOnce();
    expect(field).toHaveFocus();
  });

  it("makes a new line on Shift+Enter instead of saving", async () => {
    const { save, field } = renderBox();
    await userEvent.type(field, "first{Shift>}{Enter}{/Shift}second");
    expect(save).not.toHaveBeenCalled();
    expect(field).toHaveValue("first\nsecond");
    expect(screen.getByText("12 / 10,000")).toBeInTheDocument();
  });

  it("doesn't save while an input method is composing", () => {
    const { save, field } = renderBox();
    fireEvent.change(field, { target: { value: "にほん" } });
    fireEvent.keyDown(field, { key: "Enter", isComposing: true });
    expect(save).not.toHaveBeenCalled();
  });

  it("keeps the words when the save fails", async () => {
    const { field, onSaved } = renderBox(vi.fn(async () => false));
    await userEvent.type(field, "keep me{Enter}");
    expect(field).toHaveValue("keep me");
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("is read-only with a spinner label while saving", () => {
    const { field } = renderBox(vi.fn(async () => true), true);
    expect(field).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  });
});
