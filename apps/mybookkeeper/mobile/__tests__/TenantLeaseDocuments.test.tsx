import type { SignedLeaseAttachment } from "@mybookkeeper/api-client/types/lease/signed-lease-attachment";
import type { SignedLeaseSummary } from "@mybookkeeper/api-client/types/lease/signed-lease-summary";
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { ToastProvider } from "@platform/mobile";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import type { AxiosAdapter } from "axios";
import { Provider } from "react-redux";
import ApplicantDetailScreen from "../src/features/applicants/ApplicantDetailScreen";
import { openAttachmentFile } from "../src/features/documents/openDocumentFile";
import { workspaceChosen } from "../src/features/workspace/workspaceSlice";
import { session } from "../src/lib/session";
import { store } from "../src/lib/store";
import { aLease } from "../test-support/aLease";
import { anApplicant, startApplicantServer } from "../test-support/applicantsServer";

jest.mock("expo-router", () => ({ useIsFocused: () => false, useFocusEffect: () => undefined, router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("../src/features/documents/openDocumentFile", () => ({ openAttachmentFile: jest.fn() }));

const originalAdapter = api.defaults.adapter;

function aFile(overrides: Partial<SignedLeaseAttachment> = {}): SignedLeaseAttachment {
  return {
    id: "f1", lease_id: "l1", filename: "signed-lease.pdf", storage_key: "k", content_type: "application/pdf", size_bytes: 10,
    kind: "signed_lease", uploaded_by_user_id: "u1", uploaded_at: "2026-02-01T12:00:00Z", presigned_url: "https://files.example/first",
    is_available: true, is_locked: false, ...overrides,
  };
}

function aSummary(id: string): SignedLeaseSummary {
  const { attachments: _attachments, ...summary } = aLease({ id });
  return { ...summary, template_ids: [] };
}

beforeEach(() => {
  session.tokenStore.set("token");
  store.dispatch(baseApi.util.resetApiState());
  store.dispatch(workspaceChosen("w1"));
  jest.clearAllMocks();
});

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

async function renderScreen() {
  await render(
    <Provider store={store}>
      <ToastProvider bottomOffset={0}>
        <ApplicantDetailScreen id="a1" />
      </ToastProvider>
    </Provider>,
  );
}

function tenantWith(leases: { summary: SignedLeaseSummary; files: SignedLeaseAttachment[] }[]) {
  const server = startApplicantServer([anApplicant({ stage: "lease_signed" })]);
  server.leases = leases.map((lease) => lease.summary);
  server.leaseDetails = leases.map((lease) => aLease({ id: lease.summary.id, attachments: lease.files }));
  return server;
}

describe("the applicant page's lease documents", () => {
  it("lists each lease's files under that lease, with what each is, and leaves receipts to their own section", async () => {
    tenantWith([
      { summary: aSummary("l1"), files: [aFile(), aFile({ id: "f2", filename: "pet-notice.pdf", kind: "notice" }), aFile({ id: "f3", filename: "march-receipt.pdf", kind: "rent_receipt" })] },
      { summary: aSummary("l2"), files: [aFile({ id: "f4", lease_id: "l2", filename: "renewal.pdf", kind: "amendment" })] },
    ]);
    await renderScreen();
    expect(await screen.findByText("signed-lease.pdf")).toBeTruthy();
    expect(screen.getByText("pet-notice.pdf")).toBeTruthy();
    expect(screen.getByText("renewal.pdf")).toBeTruthy();
    expect(screen.getAllByText("march-receipt.pdf")).toHaveLength(1);
    expect(screen.getByText("Signed lease, February 1, 2026")).toBeTruthy();
    expect(screen.getByText("Amendment, February 1, 2026")).toBeTruthy();
  });

  it("opens a document with a fresh link", async () => {
    tenantWith([{ summary: aSummary("l1"), files: [aFile()] }]);
    await renderScreen();
    await fireEvent.press(await screen.findByRole("button", { name: "Open signed-lease.pdf" }));
    await waitFor(() => expect(openAttachmentFile).toHaveBeenCalledWith("https://files.example/first", expect.objectContaining({ id: "f1" })));
  });

  it("says when a lease has no documents, as the website does", async () => {
    tenantWith([{ summary: aSummary("l1"), files: [aFile({ filename: "march-receipt.pdf", kind: "rent_receipt" })] }]);
    await renderScreen();
    expect(await screen.findByText("No documents on this lease yet.")).toBeTruthy();
  });

  it("says a file's stored copy is missing instead of offering to open it", async () => {
    tenantWith([{ summary: aSummary("l1"), files: [aFile({ is_available: false })] }]);
    await renderScreen();
    expect(await screen.findByText("This file is missing.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open signed-lease.pdf" })).toBeNull();
  });

  it("shows a placeholder while a lease's files load, and keeps the lease row", async () => {
    tenantWith([{ summary: aSummary("l1"), files: [aFile()] }]);
    const answer = api.defaults.adapter as AxiosAdapter;
    api.defaults.adapter = (config) => (config.url === "/signed-leases/l1" ? new Promise(() => undefined) : answer(config));
    await renderScreen();
    expect(await screen.findByLabelText("Loading this lease's documents")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Signed|Active|March 1, 2026/ })).toBeTruthy();
  });

  it("says it couldn't load them, and retries, when the lease won't load", async () => {
    tenantWith([{ summary: aSummary("l1"), files: [aFile()] }]);
    const answer = api.defaults.adapter as AxiosAdapter;
    let failing = true;
    api.defaults.adapter = (config) =>
      failing && config.url === "/signed-leases/l1"
        ? Promise.reject(Object.assign(new Error("failed"), { isAxiosError: true, config, response: { data: { detail: "down" }, status: 500, statusText: "", headers: {}, config } }))
        : answer(config);
    await renderScreen();
    expect(await screen.findByText("I couldn't load this lease's documents.")).toBeTruthy();
    expect(screen.queryByText("No documents on this lease yet.")).toBeNull();
    failing = false;
    await fireEvent.press(within(screen.getByText("I couldn't load this lease's documents.").parent!).getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("signed-lease.pdf")).toBeTruthy();
  });

  it("asks the server for each lease once for its documents and receipts together", async () => {
    tenantWith([{ summary: aSummary("l1"), files: [aFile(), aFile({ id: "f3", filename: "march-receipt.pdf", kind: "rent_receipt" })] }]);
    const answer = api.defaults.adapter as AxiosAdapter;
    let reads = 0;
    api.defaults.adapter = (config) => {
      if (config.url === "/signed-leases/l1") reads += 1;
      return answer(config);
    };
    await renderScreen();
    await screen.findByText("march-receipt.pdf");
    await screen.findByText("signed-lease.pdf");
    expect(reads).toBe(1);
  });
});
