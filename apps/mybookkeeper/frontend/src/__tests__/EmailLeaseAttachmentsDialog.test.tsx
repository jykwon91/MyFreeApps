import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import EmailLeaseAttachmentsDialog from "@/app/features/leases/EmailLeaseAttachmentsDialog";
import type { SignedLeaseAttachment } from "@mybookkeeper/api-client/types/lease/signed-lease-attachment";

const emailMock = vi.fn();
let isLoading = false;
const showSuccessMock = vi.fn();
const showErrorMock = vi.fn();

vi.mock("@mybookkeeper/api-client/store/signedLeasesApi", () => ({
  useEmailSignedLeaseToTenantMutation: () => [emailMock, { isLoading }],
}));

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: (...args: unknown[]) => showErrorMock(...args),
  showSuccess: (...args: unknown[]) => showSuccessMock(...args),
}));

function attachment(id: string, filename: string, overrides: Partial<SignedLeaseAttachment> = {}): SignedLeaseAttachment {
  return {
    id,
    lease_id: "lease-1",
    filename,
    storage_key: `k/${id}`,
    content_type: "application/pdf",
    size_bytes: 10,
    kind: "rendered_original",
    uploaded_by_user_id: "user-1",
    uploaded_at: "2026-05-07T00:00:00Z",
    presigned_url: null,
    is_available: true,
    is_locked: false,
    ...overrides,
  };
}

const OLD = attachment("a-old", "Lease.pdf");
const ADDENDUM = attachment("a-add", "Addendum.pdf");

function renderDialog(attachments = [OLD, ADDENDUM], onClose = vi.fn()) {
  render(<EmailLeaseAttachmentsDialog leaseId="lease-1" attachments={attachments} onClose={onClose} />);
  return onClose;
}

beforeEach(() => {
  emailMock.mockReset();
  emailMock.mockReturnValue({ unwrap: () => Promise.resolve({ queued: true }) });
  showSuccessMock.mockClear();
  showErrorMock.mockClear();
  isLoading = false;
});

describe("EmailLeaseAttachmentsDialog", () => {
  it("starts with every file checked, so sending changes nothing from before", async () => {
    const onClose = renderDialog();
    expect(screen.getByTestId("email-lease-attachment-a-old")).toBeChecked();
    expect(screen.getByTestId("email-lease-attachment-a-add")).toBeChecked();
    await userEvent.click(screen.getByTestId("email-lease-attachments-send"));
    expect(emailMock).toHaveBeenCalledWith({ leaseId: "lease-1", attachmentIds: ["a-old", "a-add"] });
    await waitFor(() => expect(showSuccessMock).toHaveBeenCalledWith(expect.stringContaining("Email queued")));
    expect(onClose).toHaveBeenCalled();
  });

  it("sends only the files left checked", async () => {
    renderDialog();
    await userEvent.click(screen.getByTestId("email-lease-attachment-a-old"));
    await userEvent.click(screen.getByTestId("email-lease-attachments-send"));
    expect(emailMock).toHaveBeenCalledWith({ leaseId: "lease-1", attachmentIds: ["a-add"] });
  });

  it("can't send with nothing checked and says why", async () => {
    renderDialog();
    await userEvent.click(screen.getByTestId("email-lease-attachment-a-old"));
    await userEvent.click(screen.getByTestId("email-lease-attachment-a-add"));
    expect(screen.getByTestId("email-lease-attachments-send")).toBeDisabled();
    expect(screen.getByTestId("email-lease-attachments-none")).toBeInTheDocument();
    expect(emailMock).not.toHaveBeenCalled();
  });

  it("leaves a file with no stored copy unchecked and disabled", async () => {
    renderDialog([OLD, attachment("a-gone", "Gone.pdf", { is_available: false })]);
    const gone = screen.getByTestId("email-lease-attachment-a-gone");
    expect(gone).toBeDisabled();
    expect(gone).not.toBeChecked();
    await userEvent.click(screen.getByTestId("email-lease-attachments-send"));
    expect(emailMock).toHaveBeenCalledWith({ leaseId: "lease-1", attachmentIds: ["a-old"] });
  });

  it("shows progress and locks the controls while the send is in flight", () => {
    isLoading = true;
    renderDialog();
    expect(screen.getByTestId("email-lease-attachments-send")).toBeDisabled();
    expect(screen.getByText("Sending...")).toBeInTheDocument();
    expect(screen.getByTestId("email-lease-attachments-cancel")).toBeDisabled();
    expect(screen.getByTestId("email-lease-attachment-a-old")).toBeDisabled();
  });

  it("keeps the dialog open and shows the server's reason when the files are refused", async () => {
    emailMock.mockReturnValue({
      unwrap: () => Promise.reject({ status: 422, data: { detail: "One or more selected files don't belong to this lease." } }),
    });
    const onClose = renderDialog();
    await userEvent.click(screen.getByTestId("email-lease-attachments-send"));
    await waitFor(() => expect(showErrorMock).toHaveBeenCalledWith("One or more selected files don't belong to this lease."));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("says the lease has been emailed too often when the send allowance is spent, and stays open", async () => {
    emailMock.mockReturnValue({
      unwrap: () => Promise.reject({ status: 429, data: { detail: { code: "lease_email_rate_limited", retry_after_seconds: 1830 } } }),
    });
    const onClose = renderDialog();
    await userEvent.click(screen.getByTestId("email-lease-attachments-send"));
    await waitFor(() => expect(showErrorMock).toHaveBeenCalledWith("That's a lot of lease emails in the last hour. Try again in about 31 minutes."));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows a retry message for any other failure and stays open", async () => {
    emailMock.mockReturnValue({ unwrap: () => Promise.reject({ status: 500 }) });
    const onClose = renderDialog();
    await userEvent.click(screen.getByTestId("email-lease-attachments-send"));
    await waitFor(() => expect(showErrorMock).toHaveBeenCalledWith("Couldn't queue the tenant email. Want to try again?"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes without sending on Cancel", async () => {
    const onClose = renderDialog();
    await userEvent.click(screen.getByTestId("email-lease-attachments-cancel"));
    expect(onClose).toHaveBeenCalled();
    expect(emailMock).not.toHaveBeenCalled();
  });

  it("posts only files still on the lease when a picked one vanishes on a refetch", async () => {
    const onClose = vi.fn();
    const { rerender } = render(<EmailLeaseAttachmentsDialog leaseId="lease-1" attachments={[OLD, ADDENDUM]} onClose={onClose} />);
    rerender(<EmailLeaseAttachmentsDialog leaseId="lease-1" attachments={[ADDENDUM]} onClose={onClose} />);
    await userEvent.click(screen.getByTestId("email-lease-attachments-send"));
    expect(emailMock).toHaveBeenCalledWith({ leaseId: "lease-1", attachmentIds: ["a-add"] });
  });

  it("disables Send, and never posts an empty list, when every picked file vanishes", async () => {
    const onClose = vi.fn();
    const { rerender } = render(<EmailLeaseAttachmentsDialog leaseId="lease-1" attachments={[OLD]} onClose={onClose} />);
    rerender(<EmailLeaseAttachmentsDialog leaseId="lease-1" attachments={[]} onClose={onClose} />);
    const send = screen.getByTestId("email-lease-attachments-send");
    expect(send).toBeDisabled();
    await userEvent.click(send);
    expect(emailMock).not.toHaveBeenCalled();
  });
});
