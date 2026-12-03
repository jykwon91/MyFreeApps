import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import { baseApi } from "@platform/core/store/baseApi";
import ApplicantContactPhoneEditor from "@/app/features/applicants/ApplicantContactPhoneEditor";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("@platform/core/lib/api", () => ({ default: request }));

vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}));

import { showError, showSuccess } from "@platform/ui";

function renderEditor(phone: string | null, canWrite = true) {
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
  render(
    <Provider store={store}>
      <ApplicantContactPhoneEditor applicantId="app-1" phone={phone} canWrite={canWrite} />
    </Provider>,
  );
}

function sent() {
  return request.mock.calls.find(([args]) => args.url === "/applicants/app-1/contact-phone")?.[0];
}

describe("ApplicantContactPhoneEditor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    request.mockResolvedValue({ data: {} });
  });

  it("adds a number when there is none and shows it as a phone link", async () => {
    renderEditor(null);
    await userEvent.click(screen.getByRole("button", { name: "Add phone" }));
    await userEvent.type(screen.getByLabelText("Phone"), " (713) 555-0100 ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith("Phone saved"));
    expect(sent()).toMatchObject({ method: "PATCH", data: { contact_phone: "(713) 555-0100" } });
    expect(screen.getByRole("link", { name: "(713) 555-0100" })).toHaveAttribute("href", "tel:(713) 555-0100");
    expect(screen.getByRole("button", { name: "Change phone" })).toBeInTheDocument();
  });

  it("removes the number when the field is cleared", async () => {
    renderEditor("+17135550100");
    await userEvent.click(screen.getByRole("button", { name: "Change phone" }));
    await userEvent.clear(screen.getByLabelText("Phone"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(showSuccess).toHaveBeenCalledWith("Phone removed"));
    expect(sent()).toMatchObject({ data: { contact_phone: null } });
    expect(screen.getByTestId("sensitive-contact-phone")).toHaveTextContent("—");
  });

  it("keeps the field open with a message when the server says it isn't a number", async () => {
    request.mockRejectedValue({ response: { status: 422, data: { detail: "Enter a phone number" } } });
    renderEditor(null);
    await userEvent.click(screen.getByRole("button", { name: "Add phone" }));
    await userEvent.type(screen.getByLabelText("Phone"), "abc");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("That doesn't look like a phone number.");
    expect(screen.getByLabelText("Phone")).toHaveValue("abc");
    expect(showError).not.toHaveBeenCalled();
  });

  it("shows the number without a change button to a read-only member", () => {
    renderEditor("+17135550100", false);
    expect(screen.getByTestId("sensitive-contact-phone")).toHaveTextContent("+17135550100");
    expect(screen.queryByRole("button", { name: "Change phone" })).not.toBeInTheDocument();
  });
});
