import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { store } from "@/shared/store";
import ExtendLeaseDialog from "@/app/features/leases/ExtendLeaseDialog";

const mockExtendLease = vi.fn();

vi.mock("@mybookkeeper/api-client/store/signedLeasesApi", () => ({
  useExtendSignedLeaseMutation: vi.fn(() => [
    mockExtendLease,
    { isLoading: false },
  ]),
}));

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

import { useExtendSignedLeaseMutation } from "@mybookkeeper/api-client/store/signedLeasesApi";
import { showSuccess, showError } from "@platform/ui";

function renderDialog(
  onClose = vi.fn(),
  currentEndsOn = "2026-12-31",
  tenantHasEmail = true,
  onTenantEmailMissing = vi.fn(),
) {
  return render(
    <Provider store={store}>
      <ExtendLeaseDialog
        leaseId="lease-1"
        currentEndsOn={currentEndsOn}
        tenantHasEmail={tenantHasEmail}
        onTenantEmailMissing={onTenantEmailMissing}
        onClose={onClose}
      />
    </Provider>,
  );
}

describe("ExtendLeaseDialog", () => {
  beforeEach(() => {
    vi.mocked(mockExtendLease).mockReset();
    vi.mocked(showSuccess).mockReset();
    vi.mocked(showError).mockReset();
    vi.mocked(useExtendSignedLeaseMutation).mockReturnValue([
      mockExtendLease,
      { isLoading: false } as unknown as ReturnType<
        typeof useExtendSignedLeaseMutation
      >[1],
    ]);
  });

  it("renders dialog with current end date and required form fields", () => {
    renderDialog();
    expect(
      screen.getByRole("dialog", { name: "Extend lease" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/2026-12-31/)).toBeInTheDocument();
    expect(screen.getByTestId("extend-lease-new-end")).toBeInTheDocument();
    expect(screen.getByTestId("extend-lease-notes")).toBeInTheDocument();
    expect(screen.getByTestId("extend-lease-email-tenant")).toBeInTheDocument();
    expect(screen.getByTestId("extend-lease-confirm")).toBeDisabled();
  });

  it("disables Confirm when new date is equal to or before current", () => {
    renderDialog(undefined, "2026-12-31");
    const input = screen.getByTestId("extend-lease-new-end");
    fireEvent.change(input, { target: { value: "2026-12-31" } });
    expect(screen.getByTestId("extend-lease-confirm")).toBeDisabled();
    expect(
      screen.getByTestId("extend-lease-new-end-error"),
    ).toBeInTheDocument();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("New end date must be after 2026-12-31.");
  });

  it("enables Confirm when new date is strictly after current", () => {
    renderDialog(undefined, "2026-12-31");
    fireEvent.change(screen.getByTestId("extend-lease-new-end"), {
      target: { value: "2027-06-30" },
    });
    expect(screen.getByTestId("extend-lease-confirm")).not.toBeDisabled();
  });

  it("calls extend mutation with new_ends_on + notes + email_tenant", async () => {
    mockExtendLease.mockReturnValueOnce({ unwrap: () => Promise.resolve({}) });
    renderDialog();
    fireEvent.change(screen.getByTestId("extend-lease-new-end"), {
      target: { value: "2027-06-30" },
    });
    fireEvent.change(screen.getByTestId("extend-lease-notes"), {
      target: { value: "Six-month renewal" },
    });
    fireEvent.click(screen.getByTestId("extend-lease-email-tenant"));
    fireEvent.click(screen.getByTestId("extend-lease-confirm"));

    await waitFor(() => {
      expect(mockExtendLease).toHaveBeenCalledWith({
        leaseId: "lease-1",
        data: {
          new_ends_on: "2027-06-30",
          notes: "Six-month renewal",
          email_tenant: true,
        },
      });
    });
  });

  it("omits notes from payload when empty", async () => {
    mockExtendLease.mockReturnValueOnce({ unwrap: () => Promise.resolve({}) });
    renderDialog();
    fireEvent.change(screen.getByTestId("extend-lease-new-end"), {
      target: { value: "2027-06-30" },
    });
    fireEvent.click(screen.getByTestId("extend-lease-confirm"));

    await waitFor(() => {
      expect(mockExtendLease).toHaveBeenCalledWith({
        leaseId: "lease-1",
        data: {
          new_ends_on: "2027-06-30",
          notes: undefined,
          email_tenant: false,
        },
      });
    });
  });

  it("shows success toast and calls onClose on success", async () => {
    mockExtendLease.mockReturnValueOnce({ unwrap: () => Promise.resolve({}) });
    const onClose = vi.fn();
    renderDialog(onClose);
    fireEvent.change(screen.getByTestId("extend-lease-new-end"), {
      target: { value: "2027-06-30" },
    });
    fireEvent.click(screen.getByTestId("extend-lease-confirm"));

    await waitFor(() => {
      expect(showSuccess).toHaveBeenCalledWith("Lease extended.");
      expect(onClose).toHaveBeenCalledOnce();
    });
  });

  it("shows email-aware success message when email_tenant was checked", async () => {
    mockExtendLease.mockReturnValueOnce({ unwrap: () => Promise.resolve({}) });
    renderDialog();
    fireEvent.change(screen.getByTestId("extend-lease-new-end"), {
      target: { value: "2027-06-30" },
    });
    fireEvent.click(screen.getByTestId("extend-lease-email-tenant"));
    fireEvent.click(screen.getByTestId("extend-lease-confirm"));

    await waitFor(() => {
      expect(showSuccess).toHaveBeenCalledWith(
        "Lease extended. I'll email the tenant shortly.",
      );
    });
  });

  it("surfaces a 409 INVALID_STATUS_FOR_EXTENSION as a friendly toast", async () => {
    mockExtendLease.mockReturnValueOnce({
      unwrap: () =>
        Promise.reject({
          status: 409,
          data: {
            detail: {
              code: "INVALID_STATUS_FOR_EXTENSION",
              message: "lease is in draft",
            },
          },
        }),
    });
    const onClose = vi.fn();
    renderDialog(onClose);
    fireEvent.change(screen.getByTestId("extend-lease-new-end"), {
      target: { value: "2027-06-30" },
    });
    fireEvent.click(screen.getByTestId("extend-lease-confirm"));

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Only signed or active leases can be extended.",
      );
      expect(onClose).not.toHaveBeenCalled();
    });
  });

  it("won't offer the email when the tenant has no address", () => {
    renderDialog(vi.fn(), "2026-12-31", false);
    expect(screen.getByTestId("extend-lease-email-tenant")).toBeDisabled();
    expect(screen.getByTestId("extend-lease-no-email")).toBeInTheDocument();
  });

  it("tells a demo account the email is why nothing changed", async () => {
    mockExtendLease.mockReturnValueOnce({
      unwrap: () => Promise.reject({ status: 403, data: { detail: "This feature is not available for demo accounts" } }),
    });
    renderDialog(vi.fn(), "2026-12-31", true, vi.fn());
    fireEvent.change(screen.getByTestId("extend-lease-new-end"), {
      target: { value: "2027-06-30" },
    });
    fireEvent.click(screen.getByTestId("extend-lease-email-tenant"));
    fireEvent.click(screen.getByTestId("extend-lease-confirm"));

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith("Demo accounts can't send email. Nothing was changed.");
    });
  });

  it("says nothing changed when the lease has been emailed too often, and keeps the email choice", async () => {
    const onClose = vi.fn();
    mockExtendLease.mockReturnValueOnce({
      unwrap: () => Promise.reject({ status: 429, data: { detail: { code: "lease_email_rate_limited", retry_after_seconds: 45 } } }),
    });
    renderDialog(onClose, "2026-12-31", true, vi.fn());
    fireEvent.change(screen.getByTestId("extend-lease-new-end"), {
      target: { value: "2027-06-30" },
    });
    fireEvent.click(screen.getByTestId("extend-lease-email-tenant"));
    fireEvent.click(screen.getByTestId("extend-lease-confirm"));

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "That's a lot of lease emails in the last hour, so nothing was changed. Try again in a minute. " +
          "Or extend without emailing and send the addendum to the tenant yourself.",
      );
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("extend-lease-email-tenant")).toBeChecked();
  });

  it("says nothing changed when the address has gone since the page loaded", async () => {
    const onClose = vi.fn();
    const onTenantEmailMissing = vi.fn();
    mockExtendLease.mockReturnValueOnce({
      unwrap: () => Promise.reject({ status: 422, data: { detail: "applicant_email_missing" } }),
    });
    renderDialog(onClose, "2026-12-31", true, onTenantEmailMissing);
    fireEvent.change(screen.getByTestId("extend-lease-new-end"), {
      target: { value: "2027-06-30" },
    });
    fireEvent.click(screen.getByTestId("extend-lease-email-tenant"));
    fireEvent.click(screen.getByTestId("extend-lease-confirm"));

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith("This tenant has no email on file. Nothing was changed.");
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(onTenantEmailMissing).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("extend-lease-email-tenant")).not.toBeChecked();
  });

  it("surfaces a generic error toast on unknown failure", async () => {
    mockExtendLease.mockReturnValueOnce({
      unwrap: () => Promise.reject(new Error("network down")),
    });
    renderDialog();
    fireEvent.change(screen.getByTestId("extend-lease-new-end"), {
      target: { value: "2027-06-30" },
    });
    fireEvent.click(screen.getByTestId("extend-lease-confirm"));

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Couldn't extend the lease. Please try again.",
      );
    });
  });

  it("calls onClose when Cancel is clicked", () => {
    const onClose = vi.fn();
    renderDialog(onClose);
    fireEvent.click(screen.getByTestId("extend-lease-cancel"));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
