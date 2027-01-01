import { lazy } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { Outlet } from "react-router-dom";
import { deferred } from "@/test/deferred";

type PageModule = { default: () => React.ReactElement };

let documentsChunk = deferred<PageModule>();
// React caches a lazy component once its import settles, so each test gets a fresh one.
let DocumentsChunk = lazy(() => documentsChunk.promise);

vi.mock("@/lazyPages", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lazyPages")>()),
  Documents: () => <DocumentsChunk />,
}));
vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  useIsAuthenticated: () => true,
}));
vi.mock("@/app/components/Layout", () => ({
  default: () => (
    <div data-testid="shell">
      <Outlet />
    </div>
  ),
}));
vi.mock("@/shared/components/RequireOrg", () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import App from "@/App";

describe("lazy route pages", () => {
  beforeEach(() => {
    window.history.pushState({}, "", "/documents");
    documentsChunk = deferred<PageModule>();
    DocumentsChunk = lazy(() => documentsChunk.promise);
  });

  it("keeps the shell mounted and shows a skeleton until the page chunk arrives, then the page", async () => {
    render(<App />);

    expect(screen.getByTestId("shell")).toBeInTheDocument();
    expect(screen.getByTestId("shell-route-fallback")).toBeInTheDocument();
    expect(screen.queryByText("Documents page")).not.toBeInTheDocument();

    documentsChunk.resolve({ default: () => <p>Documents page</p> });

    expect(await screen.findByText("Documents page")).toBeInTheDocument();
    expect(screen.queryByTestId("shell-route-fallback")).not.toBeInTheDocument();
    expect(screen.getByTestId("shell")).toBeInTheDocument();
  });

  it("offers the new-version prompt, not a blank page, when a page chunk fails to load", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<App />);

    documentsChunk.reject(new TypeError("Failed to fetch dynamically imported module: /assets/Documents-abc.js"));

    expect(await screen.findByText("A new version was released")).toBeInTheDocument();
  });
});
