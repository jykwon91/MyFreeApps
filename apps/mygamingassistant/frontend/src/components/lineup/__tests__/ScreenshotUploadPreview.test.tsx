import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ScreenshotUploadPreview from "../ScreenshotUploadPreview";

function renderPreview(props: Partial<React.ComponentProps<typeof ScreenshotUploadPreview>> = {}) {
  const onChange = vi.fn();
  render(
    <ScreenshotUploadPreview
      src="blob:x"
      alt="Stand preview"
      uploading={false}
      progress={0}
      uploaded={false}
      onChange={onChange}
      {...props}
    />,
  );
  return { onChange };
}

describe("ScreenshotUploadPreview", () => {
  it("shows percent while uploading", () => {
    renderPreview({ uploading: true, progress: 42 });
    expect(screen.getByText("42%")).toBeInTheDocument();
    expect(screen.queryByText("Uploaded")).toBeNull();
  });

  it("shows Processing at 100%", () => {
    renderPreview({ uploading: true, progress: 100 });
    expect(screen.getByText("Processing…")).toBeInTheDocument();
  });

  it("shows the Uploaded badge only when done and idle", () => {
    renderPreview({ uploaded: true });
    expect(screen.getByText("Uploaded")).toBeInTheDocument();
  });

  it("Change calls onChange without triggering the container click", () => {
    const onClick = vi.fn();
    const { onChange } = renderPreview({ onClick });
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("forwards container click, title and children", () => {
    const onClick = vi.fn();
    renderPreview({ onClick, title: "pick", children: <span>marker</span> });
    fireEvent.click(screen.getByAltText("Stand preview"));
    expect(onClick).toHaveBeenCalled();
    expect(screen.getByTitle("pick")).toBeInTheDocument();
    expect(screen.getByText("marker")).toBeInTheDocument();
  });
});
