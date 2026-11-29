/** Both error boundaries send the crash they caught to the server, as a handled error naming the boundary. */
import type { ComponentType, ReactNode } from "react";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ErrorBoundary from "@/shared/components/ErrorBoundary";
import PageErrorBoundary from "@/shared/components/PageErrorBoundary";
import { reportFrontendError } from "@/shared/lib/report-frontend-error";

vi.mock("@/shared/lib/report-frontend-error", () => ({ reportFrontendError: vi.fn() }));

function Crash(): never {
  throw new TypeError("Cannot read properties of undefined");
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(reportFrontendError).mockClear();
});

describe.each([
  ["ErrorBoundary", ErrorBoundary],
  ["PageErrorBoundary", PageErrorBoundary],
] as [string, ComponentType<{ children: ReactNode }>][])("%s", (name, Boundary) => {
  it("reports the crash it caught", () => {
    render(
      <Boundary>
        <Crash />
      </Boundary>,
    );
    expect(reportFrontendError).toHaveBeenCalledTimes(1);
    expect(reportFrontendError).toHaveBeenCalledWith({
      kind: "handled",
      error: expect.objectContaining({ message: "Cannot read properties of undefined" }),
      tags: { component: name },
    });
  });

  it("reports nothing when its children render", () => {
    render(
      <Boundary>
        <p>fine</p>
      </Boundary>,
    );
    expect(reportFrontendError).not.toHaveBeenCalled();
  });
});
