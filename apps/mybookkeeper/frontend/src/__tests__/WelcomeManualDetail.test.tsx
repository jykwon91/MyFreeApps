/**
 * Unit tests for the WelcomeManualDetail page.
 *
 * Verifies:
 *   - The "Email to guest" button is DISABLED when the manual has 0 sections
 *     and ENABLED once it has at least one section (operator decision).
 *   - The loading skeleton renders while the manual query is in-flight.
 *   - The error state offers a retry.
 *   - The room manager renders, and a by-the-room manual gets a preview-scope
 *     picker whose selection filters the guest preview the way the backend
 *     filters the emailed PDF.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { store } from "@/shared/store";
import WelcomeManualDetail from "@/app/pages/WelcomeManualDetail";
import type { WelcomeManualResponse } from "@mybookkeeper/api-client/types/welcome-manual/welcome-manual-response";
import type { WelcomeManualSectionResponse } from "@mybookkeeper/api-client/types/welcome-manual/welcome-manual-section-response";
import type { WelcomeManualRoomResponse } from "@mybookkeeper/api-client/types/welcome-manual/welcome-manual-room-response";
import { WELCOME_MANUAL_MAX_SECTIONS } from "@mybookkeeper/api-client/constants/welcomeManualLimits";
import { queryStatus } from "@/test/rtk-query-status";
import { queryData } from "@/test/rtk-query-data";

let mockManual: WelcomeManualResponse | undefined;
let mockIsLoading = false;
let mockIsError = false;
let mockIsFetching = false;

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("@mybookkeeper/api-client/store/welcomeManualsApi", () => ({
  useGetWelcomeManualByIdQuery: vi.fn(() => ({
    ...queryData(mockManual),
    isLoading: mockIsLoading,
    ...queryStatus({ failed: mockIsError, fetching: mockIsFetching }),
    refetch: vi.fn(),
  })),
  useReorderSectionFieldsMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useReorderSectionImagesMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useCreateSectionMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useDeleteWelcomeManualMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useEnableWelcomeManualShareMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useUpdateWelcomeManualShareMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useRenewWelcomeManualShareMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useRevokeWelcomeManualShareMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useUpdateSectionMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useDeleteSectionMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useReorderSectionsMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useUploadSectionImagesMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useUpdateSectionImageMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useDeleteSectionImageMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useCreateSectionFieldMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useUpdateSectionFieldMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useDeleteSectionFieldMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useCreateRoomMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useUpdateRoomMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useDeleteRoomMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useCreatePlaceMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useUpdatePlaceMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
  useDeletePlaceMutation: vi.fn(() => [vi.fn(), { isLoading: false }]),
}));

vi.mock("@mybookkeeper/api-client/store/propertiesApi", () => ({
  useGetPropertiesQuery: vi.fn(() => ({ ...queryData([]) })),
}));

function makeSection(
  id: string,
  overrides: Partial<WelcomeManualSectionResponse> = {},
): WelcomeManualSectionResponse {
  return {
    id,
    manual_id: "m-1",
    room_id: null,
    title: "Wi-Fi",
    body: "instructions",
    display_order: 0,
    fields: [],
    images: [],
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeRoom(id: string, name: string, display_order: number): WelcomeManualRoomResponse {
  return {
    id,
    manual_id: "m-1",
    name,
    display_order,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}

function makeManual(
  sections: WelcomeManualSectionResponse[],
  rooms: WelcomeManualRoomResponse[] = [],
): WelcomeManualResponse {
  return {
    id: "m-1",
    organization_id: "org-1",
    user_id: "user-1",
    property_id: null,
    title: "Lakeview Welcome Guide",
    intro_text: null,
    rooms,
    sections,
    places: [],
    share_token: null,
    share_pin: null,
    share_paused: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}

function renderDetail() {
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/welcome-manuals/m-1"]}>
        <Routes>
          <Route path="/welcome-manuals/:manualId" element={<WelcomeManualDetail />} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
}

describe("WelcomeManualDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockManual = undefined;
    mockIsLoading = false;
    mockIsError = false;
    mockIsFetching = false;
  });

  it("renders the skeleton while loading", () => {
    mockIsLoading = true;
    renderDetail();
    expect(screen.getByTestId("welcome-manual-detail-skeleton")).toBeInTheDocument();
  });

  it("shows an error + retry when the query errors", () => {
    mockIsError = true;
    renderDetail();
    expect(screen.getByText(/I couldn't load this welcome manual/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("keeps the error, not a blank page, while Retry refetches", () => {
    mockIsError = true;
    mockIsFetching = true;
    renderDetail();
    expect(screen.getByText(/I couldn't load this welcome manual/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retrying..." })).toBeDisabled();
    expect(screen.queryByTestId("welcome-manual-detail-skeleton")).not.toBeInTheDocument();
  });

  it("disables the Email button when the manual has 0 sections", () => {
    mockManual = makeManual([]);
    renderDetail();
    expect(screen.getByTestId("email-welcome-manual-button")).toBeDisabled();
    // Empty-sections placeholder shows instead of section cards.
    expect(screen.getByTestId("welcome-manual-sections-empty")).toBeInTheDocument();
  });

  it("enables the Email button once the manual has at least one section", () => {
    mockManual = makeManual([makeSection("sec-1")]);
    renderDetail();
    expect(screen.getByTestId("email-welcome-manual-button")).not.toBeDisabled();
    expect(screen.getByTestId("welcome-manual-sections")).toBeInTheDocument();
  });

  it("disables Add section and shows the limit note at the section cap", () => {
    mockManual = makeManual(
      Array.from({ length: WELCOME_MANUAL_MAX_SECTIONS }, (_, i) => makeSection(`sec-${i}`, { display_order: i })),
    );
    renderDetail();
    expect(screen.getByTestId("add-welcome-manual-section-button")).toBeDisabled();
    expect(screen.getByTestId("welcome-manual-sections-cap-note")).toBeInTheDocument();
  });

  it("keeps Add section enabled below the section cap", () => {
    mockManual = makeManual([makeSection("sec-1")]);
    renderDetail();
    expect(screen.getByTestId("add-welcome-manual-section-button")).not.toBeDisabled();
    expect(screen.queryByTestId("welcome-manual-sections-cap-note")).not.toBeInTheDocument();
  });

  it("shows the host a share link paused by wrong codes", () => {
    mockManual = { ...makeManual([makeSection("sec-1")]), share_token: "tok", share_pin: "123456", share_paused: true };
    renderDetail();
    expect(screen.getByTestId("share-paused-banner")).toBeInTheDocument();
    expect(screen.queryByTestId("share-link-url-input")).not.toBeInTheDocument();
  });

  it("renders a guest preview panel beside the editor", () => {
    mockManual = makeManual([makeSection("sec-1")]);
    renderDetail();
    expect(screen.getByTestId("welcome-manual-editor-column")).toBeInTheDocument();
    expect(screen.getByTestId("welcome-manual-preview-column")).toBeInTheDocument();
    expect(screen.getByTestId("welcome-manual-preview")).toBeInTheDocument();
  });

  it("toggles the mobile view between edit and preview", () => {
    mockManual = makeManual([makeSection("sec-1")]);
    renderDetail();
    const editTab = screen.getByTestId("welcome-manual-view-toggle-edit");
    const previewTab = screen.getByTestId("welcome-manual-view-toggle-preview");
    // Editor is the default selected tab.
    expect(editTab).toHaveAttribute("aria-selected", "true");
    expect(previewTab).toHaveAttribute("aria-selected", "false");

    fireEvent.click(previewTab);
    expect(previewTab).toHaveAttribute("aria-selected", "true");
    expect(editTab).toHaveAttribute("aria-selected", "false");
  });

  it("renders the room manager, empty for a whole-place guide", () => {
    mockManual = makeManual([makeSection("sec-1")]);
    renderDetail();
    expect(screen.getByTestId("welcome-manual-room-manager")).toBeInTheDocument();
    expect(screen.getByTestId("welcome-manual-room-empty-state")).toBeInTheDocument();
  });

  describe("preview scope", () => {
    const ROOMS = [makeRoom("room-1", "Front bedroom", 0), makeRoom("room-2", "Back bedroom", 1)];

    function makeRoomManual() {
      return makeManual(
        [
          makeSection("sec-shared", { title: "House rules" }),
          makeSection("sec-front", { title: "Your room — front", room_id: "room-1" }),
          makeSection("sec-back", {
            title: "Your room — back",
            room_id: "room-2",
            display_order: 1,
          }),
        ],
        ROOMS,
      );
    }

    it("has no scope picker until the manual has rooms", () => {
      mockManual = makeManual([makeSection("sec-1")]);
      renderDetail();
      expect(
        screen.queryByTestId("welcome-manual-preview-scope"),
      ).not.toBeInTheDocument();
    });

    it("previews the shared link by default — shared sections only", () => {
      mockManual = makeRoomManual();
      renderDetail();
      const scope = screen.getByTestId("welcome-manual-preview-scope") as HTMLSelectElement;
      expect(scope.value).toBe("shared");
      const previewed = screen.getAllByTestId("welcome-manual-preview-section");
      expect(previewed).toHaveLength(1);
      expect(previewed[0]).toHaveTextContent("House rules");
    });

    it("adds only the chosen room's own sections when previewing their PDF", () => {
      mockManual = makeRoomManual();
      renderDetail();
      fireEvent.change(screen.getByTestId("welcome-manual-preview-scope"), {
        target: { value: "room-1" },
      });
      const previewed = screen.getAllByTestId("welcome-manual-preview-section");
      expect(previewed).toHaveLength(2);
      const text = previewed.map((p) => p.textContent).join(" ");
      expect(text).toContain("House rules");
      expect(text).toContain("Your room — front");
      expect(text).not.toContain("Your room — back");
    });
  });
});
