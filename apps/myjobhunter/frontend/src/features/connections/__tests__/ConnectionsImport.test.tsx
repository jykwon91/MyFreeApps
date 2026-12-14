import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConnectionsImport from "../ConnectionsImport";

const summary = vi.fn();
const upload = vi.fn();
const remove = vi.fn();

vi.mock("@myjobhunter/api-client/store/linkedinConnectionsApi", () => ({
  useGetLinkedInSummaryQuery: () => ({ refetch: vi.fn(), ...summary() }),
  useImportLinkedInConnectionsMutation: () => [(form: FormData) => ({ unwrap: () => upload(form) }), { isLoading: false }],
  useDeleteLinkedInConnectionsMutation: () => [() => ({ unwrap: () => remove() }), { isLoading: false }],
}));

vi.mock("@platform/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@platform/ui")>();
  return { ...actual, showSuccess: vi.fn(), showError: vi.fn(), extractErrorMessage: () => "offline" };
});

function choose(name: string): void {
  fireEvent.change(screen.getByLabelText("Connections.csv or the export .zip"), {
    target: { files: [new File(["x"], name)] },
  });
}

describe("ConnectionsImport", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    summary.mockReturnValue({ data: { count: 0, imported_at: null } });
    upload.mockResolvedValue({ imported: 2, skipped: 1 });
    remove.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it("explains how to get the file and reports what was imported", async () => {
    render(<ConnectionsImport />);
    expect(screen.getByText("Choose Get a copy of your data.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete connections" })).toBeNull();
    choose("Connections.csv");
    expect((await screen.findByRole("status")).textContent).toBe("Imported 2 connections. Skipped 1 broken or repeated line.");
    const form = upload.mock.calls[0][0] as FormData;
    expect((form.get("file") as File).name).toBe("Connections.csv");
  });

  it("refuses the wrong file without uploading it", () => {
    render(<ConnectionsImport />);
    choose("contacts.xlsx");
    expect(screen.getByRole("alert").textContent).toBe("Upload Connections.csv, or the .zip LinkedIn sent you.");
    expect(upload).not.toHaveBeenCalled();
  });

  it("shows why the server refused it", async () => {
    upload.mockRejectedValue(new Error("no"));
    render(<ConnectionsImport />);
    choose("export.zip");
    expect((await screen.findByRole("alert")).textContent).toBe("I couldn't import that file: offline");
  });

  it("replaces, and deletes only after confirming", async () => {
    summary.mockReturnValue({ data: { count: 2, imported_at: "2026-12-01T12:00:00Z" } });
    render(<ConnectionsImport />);
    expect(screen.getByRole("button", { name: "Replace with a new export" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete connections" }));
    expect(remove).not.toHaveBeenCalled();
    const buttons = screen.getAllByRole("button", { name: "Delete connections" });
    fireEvent.click(buttons[buttons.length - 1]);
    await waitFor(() => expect(remove).toHaveBeenCalled());
  });
});
