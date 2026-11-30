/**
 * Unit tests for WelcomeManualShareCard.
 *
 * Verifies:
 *   - Unshared state shows only the "Create share link" button.
 *   - Shared state shows the URL, PIN, copy buttons, regenerate, and revoke.
 *   - Clicking "Create share link" invokes the enable mutation.
 *   - Clicking "Revoke link" opens the confirm dialog before actually revoking.
 *   - A paused share hides the dead link and code and offers "Make a new link"
 *     (one renew request) with loading and toast feedback, and no share
 *     change can start while another is in flight.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { showError, showSuccess } from "@platform/ui";
import WelcomeManualShareCard from "@/app/features/welcome-manuals/WelcomeManualShareCard";

const inFlight = { renewing: false, revoking: false };
const enableShareMock = vi.fn((_manualId: string) => ({ unwrap: () => Promise.resolve({}) }));
const updateShareMock = vi.fn((_manualId: string) => ({
  unwrap: () =>
    Promise.resolve({ share_token: "tok", share_path: "/guide/tok", share_pin: "567890", share_paused: false }),
}));
const renewShareMock = vi.fn((_manualId: string) => ({
  unwrap: () =>
    Promise.resolve({ share_token: "tok-new", share_path: "/guide/tok-new", share_pin: "314159", share_paused: false }),
}));
const revokeShareMock = vi.fn((_manualId: string) => ({ unwrap: () => Promise.resolve(undefined) }));

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("@mybookkeeper/api-client/store/welcomeManualsApi", () => ({
  useEnableWelcomeManualShareMutation: () => [enableShareMock, { isLoading: false }],
  useUpdateWelcomeManualShareMutation: () => [updateShareMock, { isLoading: false }],
  useRenewWelcomeManualShareMutation: () => [renewShareMock, { isLoading: inFlight.renewing }],
  useRevokeWelcomeManualShareMutation: () => [revokeShareMock, { isLoading: inFlight.revoking }],
}));

describe("WelcomeManualShareCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    inFlight.renewing = false;
    inFlight.revoking = false;
  });

  it("shows only the create button when the manual is not shared", () => {
    render(<WelcomeManualShareCard manualId="m-1" shareToken={null} sharePin={null} sharePaused={false} />);
    expect(screen.getByTestId("create-share-link-button")).toBeInTheDocument();
    expect(screen.queryByTestId("share-link-url-input")).not.toBeInTheDocument();
    expect(screen.queryByTestId("revoke-share-link-button")).not.toBeInTheDocument();
  });

  it("calls the enable mutation when Create share link is clicked", () => {
    render(<WelcomeManualShareCard manualId="m-1" shareToken={null} sharePin={null} sharePaused={false} />);
    fireEvent.click(screen.getByTestId("create-share-link-button"));
    expect(enableShareMock).toHaveBeenCalledWith("m-1");
  });

  it("shows the URL, PIN, copy buttons, regenerate, and revoke once shared", () => {
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused={false} />);
    expect(screen.getByTestId("share-link-url-input")).toHaveValue(
      `${window.location.origin}/guide/tok-123`,
    );
    expect(screen.getByTestId("share-pin-input")).toHaveValue("4321");
    expect(screen.getByTestId("copy-share-link-button")).toBeInTheDocument();
    expect(screen.getByTestId("copy-share-pin-button")).toBeInTheDocument();
    expect(screen.getByTestId("regenerate-share-pin-button")).toBeInTheDocument();
    expect(screen.getByTestId("revoke-share-link-button")).toBeInTheDocument();
    expect(screen.queryByTestId("create-share-link-button")).not.toBeInTheDocument();
  });

  it("regenerates the code and shows it when the link stays the same", async () => {
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok" sharePin="4321" sharePaused={false} />);
    fireEvent.click(screen.getByTestId("regenerate-share-pin-button"));
    expect(updateShareMock).toHaveBeenCalledWith("m-1");
    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith("New code: 567890"));
  });

  it("says a new link was made when the share paused after the page loaded", async () => {
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-old" sharePin="4321" sharePaused={false} />);
    fireEvent.click(screen.getByTestId("regenerate-share-pin-button"));
    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith(
      "New link made. Send your guests the new link and code.",
    ));
  });

  it("opens the confirm dialog instead of revoking immediately", () => {
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused={false} />);
    fireEvent.click(screen.getByTestId("revoke-share-link-button"));
    expect(revokeShareMock).not.toHaveBeenCalled();
    expect(screen.getByText(/Revoke this share link\?/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
    expect(revokeShareMock).toHaveBeenCalledWith("m-1");
  });

  it("shows a paused share with Make a new link instead of the dead link and code", () => {
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused />);
    expect(screen.getByTestId("share-paused-banner")).toHaveTextContent(
      "Paused after too many wrong codes. Make a new link to share it again.",
    );
    expect(screen.getByTestId("make-new-share-link-button")).toHaveTextContent("Make a new link");
    expect(screen.queryByTestId("share-link-url-input")).not.toBeInTheDocument();
    expect(screen.queryByTestId("share-pin-input")).not.toBeInTheDocument();
    expect(screen.queryByTestId("copy-share-link-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("copy-share-pin-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("regenerate-share-pin-button")).not.toBeInTheDocument();
    expect(screen.getByTestId("revoke-share-link-button")).toBeInTheDocument();
  });

  it("does not show the paused banner on a working share", () => {
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused={false} />);
    expect(screen.queryByTestId("share-paused-banner")).not.toBeInTheDocument();
  });

  it("makes a new link with one renew request, then a toast", async () => {
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused />);
    fireEvent.click(screen.getByTestId("make-new-share-link-button"));
    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith(
      "New link made. Send your guests the new link and code.",
    ));
    expect(renewShareMock).toHaveBeenCalledTimes(1);
    expect(renewShareMock).toHaveBeenCalledWith("m-1");
    expect(revokeShareMock).not.toHaveBeenCalled();
    expect(enableShareMock).not.toHaveBeenCalled();
    expect(showError).not.toHaveBeenCalled();
  });

  it("shows progress and blocks stopping the share while a new link is being made", () => {
    inFlight.renewing = true;
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused />);
    expect(screen.getByTestId("make-new-share-link-button")).toBeDisabled();
    expect(screen.getByTestId("make-new-share-link-button")).toHaveTextContent("Making a new link…");
    expect(screen.getByTestId("revoke-share-link-button")).toBeDisabled();
  });

  it("blocks Make a new link while the share is being stopped", () => {
    inFlight.revoking = true;
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused />);
    expect(screen.getByTestId("make-new-share-link-button")).toBeDisabled();
    expect(screen.getByTestId("make-new-share-link-button")).toHaveTextContent("Make a new link");
  });

  it("says so when a new link can't be made", async () => {
    renewShareMock.mockImplementationOnce(() => ({ unwrap: () => Promise.reject(new Error("down")) }));
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused />);
    fireEvent.click(screen.getByTestId("make-new-share-link-button"));
    await waitFor(() => expect(showError).toHaveBeenCalledWith(
      "I couldn't make a new link. Want to try again?",
    ));
    expect(showSuccess).not.toHaveBeenCalled();
  });
});
