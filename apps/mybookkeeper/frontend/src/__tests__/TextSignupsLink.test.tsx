import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import TextSignupsLink from "@/app/features/tenants/TextSignupsLink";
import type { SmsConsentAccess } from "@mybookkeeper/api-client/types/sms/sms-consent-access";

let access: SmsConsentAccess | undefined;
vi.mock("@mybookkeeper/api-client/store/smsConsentsApi", () => ({
  useGetSmsConsentAccessQuery: () => ({ data: access }),
}));

function renderLink() {
  return render(
    <MemoryRouter>
      <TextSignupsLink />
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe("TextSignupsLink", () => {
  it.each([
    ["while checking", undefined],
    ["for any other account", { can_view: false }],
  ])("shows nothing %s", (_case, value) => {
    access = value;
    renderLink();
    expect(screen.queryByTestId("tenants-text-signups-link")).toBeNull();
  });

  it("links the texting account to its sign-ups", () => {
    access = { can_view: true };
    renderLink();
    expect(screen.getByRole("link", { name: "Text sign-ups" })).toHaveAttribute("href", "/sms-consents");
  });
});
