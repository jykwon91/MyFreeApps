import { infiniteQueryData } from "@/test/rtk-infinite-query-data";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { store } from "@/shared/store";
import LeaseImportDialog from "@/app/features/leases/LeaseImportDialog";
import { LEASE_PROPERTY_MESSAGES } from "@/shared/lib/lease-property-messages";
import type { ApplicantListResponse } from "@mybookkeeper/api-client/types/applicant/applicant-list-response";
import type { ApplicantSummary } from "@mybookkeeper/api-client/types/applicant/applicant-summary";

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: vi.fn(() => vi.fn()) };
});

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

const mockImportMutation = vi.fn();
vi.mock("@mybookkeeper/api-client/store/signedLeasesApi", () => ({
  useImportSignedLeaseMutation: vi.fn(() => [mockImportMutation, { isLoading: false }]),
}));

vi.mock("@mybookkeeper/api-client/store/applicantsApi", () => ({
  useListApplicantPagesInfiniteQuery: vi.fn(() => ({
    ...infiniteQueryData({
      items: [
        {
          id: "app-1",
          organization_id: "org-1",
          user_id: "user-1",
          inquiry_id: null,
          legal_name: "Jane Doe",
          employer_or_hospital: null,
          contract_start: null,
          contract_end: null,
          stage: "lead",
          tenant_ended_at: null,
          tenant_ended_reason: null,
          created_at: "2026-05-01T00:00:00Z",
          updated_at: "2026-05-01T00:00:00Z",
        } satisfies ApplicantSummary,
      ],
      total: 1,
      has_more: false,
    } satisfies ApplicantListResponse),
    isLoading: false,
    isFetching: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    isError: false,
    refetch: vi.fn(),
  })),
}));

vi.mock("@mybookkeeper/api-client/store/listingsApi", () => ({
  useListListingPagesInfiniteQuery: vi.fn(() => ({
    ...infiniteQueryData({ items: [], total: 0, has_more: false }),
    isLoading: false,
    isFetching: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    isError: false,
    refetch: vi.fn(),
  })),
}));

vi.mock("@mybookkeeper/api-client/store/propertiesApi", () => ({
  useGetPropertiesQuery: () => ({
    data: [
      { id: "prop-1", name: "Main House", is_active: true },
      { id: "prop-2", name: "Back Cottage", is_active: true },
    ],
    error: undefined,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

// The applicant's inquiry was for Main House unless a test says otherwise.
const mockUseInquiryPropertyId = vi.fn();
vi.mock("@mybookkeeper/api-client/hooks/useInquiryPropertyId", () => ({
  useInquiryPropertyId: (inquiryId: unknown) => mockUseInquiryPropertyId(inquiryId),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderDialog(onClose = vi.fn()) {
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <LeaseImportDialog onClose={onClose} />
      </MemoryRouter>
    </Provider>,
  );
}

function makeFile(name: string, type = "application/pdf"): File {
  return new File([new Uint8Array([37, 80, 68, 70])], name, { type });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("LeaseImportDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockImportMutation.mockReset();
    mockUseInquiryPropertyId.mockReturnValue({ propertyId: "prop-1", isResolving: false });
  });

  it("renders the dialog with required elements", () => {
    renderDialog();
    expect(screen.getByTestId("lease-import-dialog")).toBeInTheDocument();
    expect(screen.getByTestId("import-applicant-select")).toBeInTheDocument();
    expect(screen.getByTestId("import-file-drop-zone")).toBeInTheDocument();
    expect(screen.getByTestId("import-submit")).toBeInTheDocument();
    expect(screen.getByLabelText("Choose lease documents to import")).toBe(screen.getByTestId("import-file-input"));
  });

  it("submit button is disabled when no applicant selected", () => {
    renderDialog();
    const submitBtn = screen.getByTestId("import-submit");
    // No applicant and no file — should be disabled.
    expect(submitBtn).toBeDisabled();
  });

  it("submit button is disabled when applicant selected but no files", () => {
    renderDialog();
    const select = screen.getByTestId("import-applicant-select");
    fireEvent.change(select, { target: { value: "app-1" } });
    const submitBtn = screen.getByTestId("import-submit");
    expect(submitBtn).toBeDisabled();
  });

  it("submit button is enabled when applicant + file selected", () => {
    renderDialog();
    const select = screen.getByTestId("import-applicant-select");
    fireEvent.change(select, { target: { value: "app-1" } });

    const fileInput = screen.getByTestId("import-file-input");
    fireEvent.change(fileInput, {
      target: { files: [makeFile("lease.pdf")] },
    });
    expect(screen.getByTestId("import-submit")).toBeDisabled();

    fireEvent.change(screen.getByTestId("import-starts-on"), { target: { value: "2026-06-01" } });
    expect(screen.getByTestId("import-submit")).not.toBeDisabled();
  });

  it("calls importLease mutation on submit with correct payload", async () => {
    mockImportMutation.mockResolvedValueOnce({
      data: {
        id: "lease-1",
        attachments: [{ id: "att-1" }],
        kind: "imported",
        status: "signed",
        templates: [],
      },
      unwrap: async () => ({
        id: "lease-1",
        attachments: [{ id: "att-1" }],
        kind: "imported",
        status: "signed",
        templates: [],
      }),
    });

    // RTK mutations return { unwrap } — mock that properly.
    mockImportMutation.mockImplementation(() => ({
      unwrap: vi.fn().mockResolvedValue({
        id: "lease-1",
        attachments: [{ id: "att-1" }],
        kind: "imported",
        status: "signed",
        templates: [],
      }),
    }));

    renderDialog();
    const select = screen.getByTestId("import-applicant-select");
    fireEvent.change(select, { target: { value: "app-1" } });

    const fileInput = screen.getByTestId("import-file-input");
    const file = makeFile("lease.pdf");
    fireEvent.change(fileInput, { target: { files: [file] } });
    fireEvent.change(screen.getByTestId("import-starts-on"), { target: { value: "2026-06-01" } });

    const form = screen.getByTestId("lease-import-form");
    fireEvent.submit(form);

    await waitFor(() => {
      expect(mockImportMutation).toHaveBeenCalledOnce();
      const form = mockImportMutation.mock.calls[0][0] as FormData;
      expect(form.get("applicant_id")).toBe("app-1");
      expect(form.get("property_id")).toBe("prop-1");
      expect(form.get("status")).toBe("signed");
      expect(form.getAll("files")).toEqual([file]);
    });
  });

  it("shows error toast when import fails", async () => {
    const { showError } = await import("@platform/ui");

    mockImportMutation.mockImplementation(() => ({
      unwrap: vi.fn().mockRejectedValue(new Error("500 Internal Server Error")),
    }));

    renderDialog();
    const select = screen.getByTestId("import-applicant-select");
    fireEvent.change(select, { target: { value: "app-1" } });

    const fileInput = screen.getByTestId("import-file-input");
    fireEvent.change(fileInput, { target: { files: [makeFile("lease.pdf")] } });
    fireEvent.change(screen.getByTestId("import-starts-on"), { target: { value: "2026-06-01" } });

    const form = screen.getByTestId("lease-import-form");
    fireEvent.submit(form);

    await waitFor(() => {
      expect(showError).toHaveBeenCalled();
    });
  });

  it("won't take an end date before the start date, and says why on the field", () => {
    renderDialog();
    fireEvent.change(screen.getByTestId("import-applicant-select"), { target: { value: "app-1" } });
    fireEvent.change(screen.getByTestId("import-file-input"), { target: { files: [makeFile("lease.pdf")] } });
    fireEvent.change(screen.getByTestId("import-starts-on"), { target: { value: "2026-06-01" } });
    fireEvent.change(screen.getByTestId("import-ends-on"), { target: { value: "2026-05-01" } });

    expect(screen.getByTestId("import-ends-on-error")).toHaveTextContent("can't be before");
    expect(screen.getByTestId("import-ends-on")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByTestId("import-ends-on")).toHaveAccessibleDescription(screen.getByTestId("import-ends-on-error").textContent ?? "");
    expect(screen.getByTestId("import-submit")).toBeDisabled();
    fireEvent.change(screen.getByTestId("import-ends-on"), { target: { value: "2026-06-02" } });
    expect(screen.queryByTestId("import-ends-on-error")).toBeNull();
    expect(screen.getByTestId("import-submit")).not.toBeDisabled();
  });

  it("sends trimmed notes and the dates", async () => {
    mockImportMutation.mockImplementation(() => ({
      unwrap: vi.fn().mockResolvedValue({ id: "lease-1", attachments: [], kind: "imported", status: "signed", templates: [] }),
    }));
    renderDialog();
    fireEvent.change(screen.getByTestId("import-applicant-select"), { target: { value: "app-1" } });
    fireEvent.change(screen.getByTestId("import-file-input"), { target: { files: [makeFile("lease.pdf")] } });
    fireEvent.change(screen.getByTestId("import-starts-on"), { target: { value: "2026-06-01" } });
    fireEvent.change(screen.getByTestId("import-notes"), { target: { value: "  kitchen table " } });
    fireEvent.submit(screen.getByTestId("lease-import-form"));

    await waitFor(() => expect(mockImportMutation).toHaveBeenCalledOnce());
    const form = mockImportMutation.mock.calls[0][0] as FormData;
    expect(form.get("notes")).toBe("kitchen table");
    expect(form.get("starts_on")).toBe("2026-06-01");
    expect(form.get("ends_on")).toBeNull();
  });

  it("keeps the characters-left counter", () => {
    renderDialog();
    fireEvent.change(screen.getByTestId("import-notes"), { target: { value: "x".repeat(30) } });
    expect(screen.getByText("1970")).toBeInTheDocument();
  });

  it("calls onClose when cancel is clicked", () => {
    const onClose = vi.fn();
    renderDialog(onClose);
    const cancelBtn = screen.getByTestId("import-cancel");
    fireEvent.click(cancelBtn);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("shows file chips after files are selected", () => {
    renderDialog();
    const fileInput = screen.getByTestId("import-file-input");
    fireEvent.change(fileInput, {
      target: { files: [makeFile("lease.pdf"), makeFile("inspection.pdf")] },
    });
    expect(screen.getByTestId("import-file-list")).toBeInTheDocument();
    expect(screen.getByText("lease.pdf")).toBeInTheDocument();
    expect(screen.getByText("inspection.pdf")).toBeInTheDocument();
  });

  it("removes a file when remove button is clicked", () => {
    renderDialog();
    const fileInput = screen.getByTestId("import-file-input");
    fireEvent.change(fileInput, {
      target: { files: [makeFile("lease.pdf")] },
    });
    expect(screen.getByText("lease.pdf")).toBeInTheDocument();

    const removeBtn = screen.getByTestId("import-remove-file-0");
    fireEvent.click(removeBtn);
    expect(screen.queryByText("lease.pdf")).not.toBeInTheDocument();
  });

  describe("the house", () => {
    function pickApplicantAndFile() {
      fireEvent.change(screen.getByTestId("import-applicant-select"), { target: { value: "app-1" } });
      fireEvent.change(screen.getByTestId("import-file-input"), { target: { files: [makeFile("lease.pdf")] } });
      fireEvent.change(screen.getByTestId("import-starts-on"), { target: { value: "2026-06-01" } });
    }

    it("starts on the inquiry's house and says where it came from", () => {
      renderDialog();
      pickApplicantAndFile();

      expect(screen.getByTestId("import-property-select")).toHaveValue("prop-1");
      expect(screen.getByTestId("import-property-select-hint")).toHaveTextContent(LEASE_PROPERTY_MESSAGES.prefilledHint);
    });

    it("won't import without a house, and sends the one picked", async () => {
      mockUseInquiryPropertyId.mockReturnValue({ propertyId: null, isResolving: false });
      mockImportMutation.mockImplementation(() => ({
        unwrap: vi.fn().mockResolvedValue({ id: "lease-1", attachments: [], kind: "imported", status: "signed", templates: [] }),
      }));
      renderDialog();
      pickApplicantAndFile();

      expect(screen.getByTestId("import-submit")).toBeDisabled();
      fireEvent.change(screen.getByTestId("import-property-select"), { target: { value: "prop-2" } });
      expect(screen.getByTestId("import-submit")).not.toBeDisabled();
      fireEvent.submit(screen.getByTestId("lease-import-form"));

      await waitFor(() => expect(mockImportMutation).toHaveBeenCalledOnce());
      expect((mockImportMutation.mock.calls[0][0] as FormData).get("property_id")).toBe("prop-2");
    });

    it("holds the import while the inquiry's house is looked up", () => {
      mockUseInquiryPropertyId.mockReturnValue({ propertyId: null, isResolving: true });
      renderDialog();
      pickApplicantAndFile();

      expect(screen.getByTestId("import-property-select-skeleton")).toBeInTheDocument();
      expect(screen.getByTestId("import-submit")).toBeDisabled();
    });

    it("says so when the listing is for another house", async () => {
      const { showError } = await import("@platform/ui");
      mockImportMutation.mockImplementation(() => ({
        unwrap: vi.fn().mockRejectedValue({ status: 422, data: { detail: { code: "LISTING_PROPERTY_MISMATCH", message: "x" } } }),
      }));
      renderDialog();
      pickApplicantAndFile();
      fireEvent.submit(screen.getByTestId("lease-import-form"));

      await waitFor(() => expect(showError).toHaveBeenCalledWith(LEASE_PROPERTY_MESSAGES.listingMismatch));
    });
  });
});
