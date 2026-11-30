/**
 * Unit tests for WelcomeManualShareCard.
 *
 * Verifies:
 *   - Unshared state shows only the "Create share link" button.
 *   - Shared state shows the URL, PIN, copy buttons, regenerate, and revoke.
 *   - Clicking "Create share link" invokes the enable mutation.
 *   - Clicking "Revoke link" opens the confirm dialog before actually revoking.
 *   - A paused share hides the dead link and code and offers "Make a new link"
 *     (stop sharing, then share again) with loading and toast feedback.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { showError, showSuccess } from "@platform/ui";
import WelcomeManualShareCard from "@/app/features/welcome-manuals/WelcomeManualShareCard";

const calls: string[] = [];
const enableShareMock = vi.fn((_manualId: string) => ({
  unwrap: () => {
    calls.push("enable");
    return Promise.resolve({});
  },
}));
const updateShareMock = vi.fn((_manualId: string) => ({
  unwrap: () =>
    Promise.resolve({ share_token: "tok", share_path: "/guide/tok", share_pin: "567890", share_paused: false }),
}));
const revokeShareMock = vi.fn((_manualId: string) => ({
  unwrap: () => {
    calls.push("revoke");
    return Promise.resolve(undefined);
  },
}));

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("@mybookkeeper/api-client/store/welcomeManualsApi", () => ({
  useEnableWelcomeManualShareMutation: () => [enableShareMock, { isLoading: false }],
  useUpdateWelcomeManualShareMutation: () => [updateShareMock, { isLoading: false }],
  useRevokeWelcomeManualShareMutation: () => [revokeShareMock, { isLoading: false }],
}));

describe("WelcomeManualShareCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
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

  it("calls the regenerate mutation when Regenerate code is clicked", () => {
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused={false} />);
    fireEvent.click(screen.getByTestId("regenerate-share-pin-button"));
    expect(updateShareMock).toHaveBeenCalledWith("m-1");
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

  it("makes a new link by stopping and restarting sharing, showing progress then a toast", async () => {
    let finishRevoke: () => void = () => undefined;
    revokeShareMock.mockImplementationOnce(() => ({
      unwrap: () =>
        new Promise<undefined>((resolve) => {
          finishRevoke = () => {
            calls.push("revoke");
            resolve(undefined);
          };
        }),
    }));
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused />);
    fireEvent.click(screen.getByTestId("make-new-share-link-button"));

    await waitFor(() => expect(screen.getByTestId("make-new-share-link-button")).toBeDisabled());
    expect(screen.getByTestId("make-new-share-link-button")).toHaveTextContent("Making a new link…");
    expect(screen.getByTestId("revoke-share-link-button")).toBeDisabled();

    finishRevoke();
    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith(
      "New link made. Send your guests the new link and code.",
    ));
    expect(calls).toEqual(["revoke", "enable"]);
    expect(revokeShareMock).toHaveBeenCalledWith("m-1");
    expect(enableShareMock).toHaveBeenCalledWith("m-1");
    expect(screen.getByTestId("make-new-share-link-button")).not.toBeDisabled();
  });

  it("says so when a new link can't be made", async () => {
    enableShareMock.mockImplementationOnce(() => ({ unwrap: () => Promise.reject(new Error("down")) }));
    render(<WelcomeManualShareCard manualId="m-1" shareToken="tok-123" sharePin="4321" sharePaused />);
    fireEvent.click(screen.getByTestId("make-new-share-link-button"));
    await waitFor(() => expect(showError).toHaveBeenCalledWith(
      "I couldn't make a new link. Want to try again?",
    ));
    expect(showSuccess).not.toHaveBeenCalled();
  });
});
