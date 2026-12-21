import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import AnalyzeJdInput from "../AnalyzeJdInput";

const baseProps = {
  urlValue: "https://jobs.example.com/1",
  textValue: "A job description",
  isSubmitting: false,
  onChangeMode: vi.fn(),
  onChangeUrl: vi.fn(),
  onChangeText: vi.fn(),
  onSubmitUrl: vi.fn(),
  onSubmitText: vi.fn(),
  onPasteUrl: vi.fn(),
};

describe("AnalyzeJdInput for a user outside private testing", () => {
  it.each(["url", "text"] as const)("disables Analyze and says why in %s mode", (mode) => {
    render(<AnalyzeJdInput {...baseProps} mode={mode} aiEnabled={false} />);
    expect(screen.getByRole("button", { name: "Analyze this job" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("AI features are in private testing.");
  });

  it.each(["url", "text"] as const)("keeps Analyze on by default in %s mode", (mode) => {
    render(<AnalyzeJdInput {...baseProps} mode={mode} />);
    expect(screen.getByRole("button", { name: "Analyze this job" })).toBeEnabled();
    expect(screen.queryByText("AI features are in private testing.")).toBeNull();
  });
});
