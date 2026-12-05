import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { baseApi } from "@platform/core/store/baseApi";
import ApplicantAlternateEmailEditor from "@/app/features/applicants/ApplicantAlternateEmailEditor";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("@platform/core/lib/api", () => ({ default: request }));

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

import { showError, showSuccess } from "@platform/ui";

function renderEditor(email: string | null, canWrite = true) {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <ApplicantAlternateEmailEditor applicantId="app-1" email={email} canWrite={canWrite} />
    </Provider>,
  );
}

function sentBody() {
  return request.mock.calls.find(([args]) => args.url === "/applicants/app-1/alternate-contact-email")?.[0];
}

async function typeAndSave(open: string, value: string) {
  await userEvent.click(screen.getByRole("button", { name: open }));
  const field = screen.getByLabelText("Alternate email");
  await userEvent.clear(field);
  if (value) await userEvent.type(field, value);
  await userEvent.click(screen.getByRole("button", { name: "Save" }));
}

describe("ApplicantAlternateEmailEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    request.mockResolvedValue({ data: {} });
  });

  it("adds a second address", async () => {
    renderEditor(null);
    await typeAndSave("Add alternate email", " ann.work@example.com ");

    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith("Alternate email saved"));
    expect(sentBody()).toMatchObject({ method: "PATCH", data: { alternate_contact_email: "ann.work@example.com" } });
    expect(screen.getByRole("link", { name: "ann.work@example.com" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Change alternate email" })).toBeInTheDocument();
  });

  it("removes it when the field is cleared", async () => {
    renderEditor("old@example.com");
    await typeAndSave("Change alternate email", "");

    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith("Alternate email removed"));
    expect(sentBody()?.data).toEqual({ alternate_contact_email: null });
  });

  it.each([
    [422, "That doesn't look like an email address."],
    [409, "That's already their email. Enter a different address."],
  ])("says on the field why the server refused it (%i)", async (status, words) => {
    request.mockRejectedValue({ response: { status, data: { detail: "refused" } } });
    renderEditor(null);
    await typeAndSave("Add alternate email", "ann@example.com");

    expect(await screen.findByRole("alert")).toHaveTextContent(words);
    expect(screen.getByLabelText("Alternate email")).toHaveAttribute("aria-invalid", "true");
    expect(showError).not.toHaveBeenCalled();
  });

  it("offers no edit to read-only members", () => {
    renderEditor("old@example.com", false);
    expect(screen.queryByRole("button", { name: /email/i })).not.toBeInTheDocument();
  });
});
