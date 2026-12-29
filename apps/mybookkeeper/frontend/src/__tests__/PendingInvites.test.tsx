import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PendingInvites from "@/app/features/organizations/PendingInvites";
import type { OrgInvite } from "@mybookkeeper/api-client/types/organization/OrgInvite";

const mockCancel = vi.fn();
const mockCreate = vi.fn();

vi.mock("@mybookkeeper/api-client/store/membersApi", () => ({
  useListInvitesQuery: vi.fn(),
  useCancelInviteMutation: vi.fn(() => [mockCancel, { isLoading: false }]),
  useCreateInviteMutation: vi.fn(() => [mockCreate, { isLoading: false }]),
}));

vi.mock("@/shared/hooks/useCurrentOrg", () => ({
  useActiveOrgId: vi.fn(() => "org-1"),
}));

import { useListInvitesQuery } from "@mybookkeeper/api-client/store/membersApi";

function makeInvite(overrides: Partial<OrgInvite> = {}): OrgInvite {
  return {
    id: crypto.randomUUID(),
    organization_id: "org-1",
    email: "invited@test.com",
    org_role: "user",
    status: "pending",
    email_sent: true,
    created_at: "2024-01-01T00:00:00Z",
    expires_at: new Date(Date.now() + 86400000 * 7).toISOString(),
    ...overrides,
  };
}

function showInvites(invites: OrgInvite[]) {
  vi.mocked(useListInvitesQuery).mockReturnValue({
    currentData: invites,
    isLoading: false,
  } as unknown as ReturnType<typeof useListInvitesQuery>);
}

function cancelSucceeds() {
  mockCancel.mockReturnValueOnce({ unwrap: () => Promise.resolve(undefined) });
}

function cancelFails(error: unknown) {
  mockCancel.mockReturnValueOnce({ unwrap: () => Promise.reject(error) });
}

describe("PendingInvites", () => {
  const onSuccess = vi.fn();
  const onError = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders pending invites", () => {
    showInvites([makeInvite({ email: "test@example.com" })]);
    render(<PendingInvites />);

    expect(screen.getByText("test@example.com")).toBeInTheDocument();
    expect(screen.getByText("Pending")).toBeInTheDocument();
    expect(screen.queryByText("Email didn't send")).not.toBeInTheDocument();
  });

  it("says the invites didn't load, instead of none pending, and retries", async () => {
    const refetch = vi.fn();
    vi.mocked(useListInvitesQuery).mockReturnValue({
      currentData: undefined,
      error: { status: "FETCH_ERROR", error: "Network Error" },
      isFetching: false,
      refetch,
    } as unknown as ReturnType<typeof useListInvitesQuery>);
    render(<PendingInvites />);

    expect(screen.getByText("I couldn't load the pending invites.")).toBeInTheDocument();
    expect(screen.queryByText("No pending invites.")).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("keeps showing the invites it has when a later reload fails", () => {
    vi.mocked(useListInvitesQuery).mockReturnValue({
      currentData: [makeInvite({ email: "kept@test.com" })],
      error: { status: 500 },
      isFetching: false,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListInvitesQuery>);
    render(<PendingInvites />);

    expect(screen.getByText("kept@test.com")).toBeInTheDocument();
    expect(screen.queryByText("I couldn't load the pending invites.")).not.toBeInTheDocument();
  });

  it("shows the retry is in flight", () => {
    vi.mocked(useListInvitesQuery).mockReturnValue({
      currentData: undefined,
      error: { status: 500 },
      isFetching: true,
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useListInvitesQuery>);
    render(<PendingInvites />);

    expect(screen.getByRole("button", { name: /Retrying/ })).toBeDisabled();
  });

  it("never shows another organization's invites while this one loads", () => {
    vi.mocked(useListInvitesQuery).mockReturnValue({
      data: [makeInvite({ email: "old-org@example.com" })],
      currentData: undefined,
      isFetching: true,
    } as unknown as ReturnType<typeof useListInvitesQuery>);
    render(<PendingInvites />);

    expect(screen.queryByText("old-org@example.com")).not.toBeInTheDocument();
  });

  it("shows empty message when no pending invites", () => {
    showInvites([]);
    render(<PendingInvites />);

    expect(screen.getByText("No pending invites.")).toBeInTheDocument();
  });

  it("filters out accepted invites", () => {
    showInvites([
      makeInvite({ email: "pending@test.com", status: "pending" }),
      makeInvite({ email: "accepted@test.com", status: "accepted" }),
    ]);
    render(<PendingInvites />);

    expect(screen.getByText("pending@test.com")).toBeInTheDocument();
    expect(screen.queryByText("accepted@test.com")).not.toBeInTheDocument();
  });

  it("marks a pending invite past its expiry as Expired, since it can no longer be accepted", () => {
    showInvites([makeInvite({ email: "late@test.com", expires_at: new Date(Date.now() - 86400000).toISOString() })]);
    render(<PendingInvites />);

    expect(screen.getByText("Expired")).toBeInTheDocument();
    expect(screen.queryByText("Pending")).not.toBeInTheDocument();
  });

  it("flags an invite whose email didn't send", () => {
    showInvites([makeInvite({ email_sent: false })]);
    render(<PendingInvites />);

    expect(screen.getByText("Email didn't send")).toBeInTheDocument();
  });

  it("cancels an invite from its named button", async () => {
    const invite = makeInvite({ email: "bye@test.com" });
    showInvites([invite]);
    cancelSucceeds();
    render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

    await userEvent.setup().click(screen.getByRole("button", { name: "Cancel invite for bye@test.com" }));

    expect(mockCancel).toHaveBeenCalledWith({ orgId: "org-1", inviteId: invite.id });
    expect(onSuccess).toHaveBeenCalledWith("Invite for bye@test.com cancelled");
    expect(onError).not.toHaveBeenCalled();
  });

  it("says an invite is already gone on 404", async () => {
    showInvites([makeInvite({ email: "gone@test.com" })]);
    cancelFails({ status: 404, data: { detail: "Invite not found or already accepted" } });
    render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

    await userEvent.setup().click(screen.getByRole("button", { name: "Cancel invite for gone@test.com" }));

    expect(onError).toHaveBeenCalledWith("That invite is already gone.");
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("asks to try again when the cancel fails for another reason", async () => {
    showInvites([makeInvite({ email: "flaky@test.com" })]);
    cancelFails({ status: "FETCH_ERROR", error: "Network Error" });
    render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

    await userEvent.setup().click(screen.getByRole("button", { name: "Cancel invite for flaky@test.com" }));

    expect(onError).toHaveBeenCalledWith("I couldn't cancel that invite. Try again.");
  });

  it("passes on the server's reason when it refuses the cancel", async () => {
    showInvites([makeInvite({ email: "kept@test.com" })]);
    cancelFails({ status: 403, data: { detail: "Insufficient organization permissions" } });
    render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

    await userEvent.setup().click(screen.getByRole("button", { name: "Cancel invite for kept@test.com" }));

    expect(onError).toHaveBeenCalledWith("Insufficient organization permissions");
  });

  it("shows the cancel is in flight and ignores a second click", async () => {
    showInvites([makeInvite({ email: "slow@test.com" })]);
    let finish: () => void = () => {};
    mockCancel.mockReturnValueOnce({ unwrap: () => new Promise<void>((resolve) => { finish = resolve; }) });
    render(<PendingInvites onSuccess={onSuccess} onError={onError} />);
    const button = screen.getByRole("button", { name: "Cancel invite for slow@test.com" });

    const user = userEvent.setup();
    await user.click(button);
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(mockCancel).toHaveBeenCalledTimes(1);

    await act(async () => finish());
    expect(button).not.toBeDisabled();
    expect(onSuccess).toHaveBeenCalledWith("Invite for slow@test.com cancelled");
  });

  describe("send again", () => {
    function resendAnswers(result: () => Promise<unknown>) {
      mockCreate.mockReturnValueOnce({ unwrap: result });
    }

    it("sends the same invite again with the same role", async () => {
      showInvites([makeInvite({ email: "again@test.com", org_role: "viewer" })]);
      resendAnswers(() => Promise.resolve(makeInvite({ email: "again@test.com", email_sent: true })));
      render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

      await userEvent.setup().click(screen.getByRole("button", { name: "Send the invite to again@test.com again" }));

      expect(mockCreate).toHaveBeenCalledWith({ orgId: "org-1", email: "again@test.com", orgRole: "viewer" });
      expect(onSuccess).toHaveBeenCalledWith("Invite sent to again@test.com");
      expect(mockCancel).not.toHaveBeenCalled();
    });

    it("never resends as an owner", async () => {
      showInvites([makeInvite({ email: "owner@test.com", org_role: "owner" })]);
      resendAnswers(() => Promise.resolve(makeInvite({ email_sent: true })));
      render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

      await userEvent.setup().click(screen.getByRole("button", { name: "Send the invite to owner@test.com again" }));

      expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ orgRole: "user" }));
    });

    it("says so when the new invite's email didn't send", async () => {
      showInvites([makeInvite({ email: "typo@test.com" })]);
      resendAnswers(() => Promise.resolve(makeInvite({ email: "typo@test.com", email_sent: false })));
      render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

      await userEvent.setup().click(screen.getByRole("button", { name: "Send the invite to typo@test.com again" }));

      expect(onError).toHaveBeenCalledWith(expect.stringContaining("couldn't send the email to typo@test.com"));
      expect(onSuccess).not.toHaveBeenCalled();
    });

    it("passes on the server's reason when they've already joined", async () => {
      showInvites([makeInvite({ email: "joined@test.com" })]);
      resendAnswers(() => Promise.reject({ status: 400, data: { detail: "User is already a member of this organization" } }));
      render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

      await userEvent.setup().click(screen.getByRole("button", { name: "Send the invite to joined@test.com again" }));

      expect(onError).toHaveBeenCalledWith("User is already a member of this organization");
    });

    it("says a temporary inbox can't be invited when the resend is refused for one", async () => {
      showInvites([makeInvite({ email: "old@mailinator.com" })]);
      resendAnswers(() => Promise.reject({ status: 422, data: { detail: [{ loc: ["body", "email"], type: "disposable_email", msg: "Use a permanent email address." }] } }));
      render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

      await userEvent.setup().click(screen.getByRole("button", { name: "Send the invite to old@mailinator.com again" }));

      expect(onError).toHaveBeenCalledWith("That address can't receive an invite: temporary inbox services aren't accepted.");
    });

    it("asks to try again when the resend is refused for any other 422", async () => {
      showInvites([makeInvite({ email: "odd@test.com" })]);
      resendAnswers(() => Promise.reject({ status: 422, data: { detail: [{ loc: ["body", "email"], type: "value_error", msg: "not an email" }] } }));
      render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

      await userEvent.setup().click(screen.getByRole("button", { name: "Send the invite to odd@test.com again" }));

      expect(onError).toHaveBeenCalledWith("I couldn't send that invite again. Try again.");
    });

    it("asks to try again when the resend fails for another reason", async () => {
      showInvites([makeInvite({ email: "flaky@test.com" })]);
      resendAnswers(() => Promise.reject({ status: "FETCH_ERROR", error: "Network Error" }));
      render(<PendingInvites onSuccess={onSuccess} onError={onError} />);

      await userEvent.setup().click(screen.getByRole("button", { name: "Send the invite to flaky@test.com again" }));

      expect(onError).toHaveBeenCalledWith("I couldn't send that invite again. Try again.");
    });

    it("locks the row while sending, so cancel and a second send wait", async () => {
      showInvites([makeInvite({ email: "slow@test.com" })]);
      let finish: (value: unknown) => void = () => {};
      const pending = new Promise((resolve) => { finish = resolve; });
      resendAnswers(() => pending);
      render(<PendingInvites onSuccess={onSuccess} onError={onError} />);
      const user = userEvent.setup();

      await user.click(screen.getByRole("button", { name: "Send the invite to slow@test.com again" }));
      expect(screen.getByRole("button", { name: "Send the invite to slow@test.com again" })).toBeDisabled();
      expect(screen.getByText("Sending…")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Cancel invite for slow@test.com" })).toBeDisabled();
      expect(mockCreate).toHaveBeenCalledTimes(1);

      await act(async () => finish(makeInvite({ email: "slow@test.com", email_sent: true })));
      expect(screen.getByRole("button", { name: "Cancel invite for slow@test.com" })).not.toBeDisabled();
      expect(onSuccess).toHaveBeenCalledWith("Invite sent to slow@test.com");
    });
  });
});
