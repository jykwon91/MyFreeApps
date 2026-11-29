import { render } from "@testing-library/react";
import { MemoryRouter, Outlet, Route } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import ReportedRoutes from "@/shared/components/ReportedRoutes";
import * as reporter from "@/shared/lib/report-frontend-error";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ReportedRoutes>
        <Route path="/login" element={<p>login</p>} />
        <Route path="/invite/:token" element={<p>invite</p>} />
        <Route path="/" element={<Outlet />}>
          <Route index element={<p>home</p>} />
          <Route path="documents/:id" element={<p>document</p>} />
        </Route>
      </ReportedRoutes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ReportedRoutes", () => {
  it.each([
    ["/invite/abc123", "/invite/:token", "invite"],
    ["/documents/42", "/documents/:id", "document"],
    ["/", "/", "home"],
    ["/login", "/login", "login"],
  ])("at %s reports %s and renders the route", (path, pattern, text) => {
    const setScreen = vi.spyOn(reporter, "setReportedScreen");
    const { getByText } = renderAt(path);
    expect(getByText(text)).toBeTruthy();
    expect(setScreen).toHaveBeenLastCalledWith(pattern);
  });

  it("reports no screen where no route matches", () => {
    const setScreen = vi.spyOn(reporter, "setReportedScreen");
    renderAt("/nowhere");
    expect(setScreen).toHaveBeenLastCalledWith(null);
  });
});
