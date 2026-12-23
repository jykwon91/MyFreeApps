import { lazy, type ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import LazyRoute from "@/components/routing/LazyRoute";
import StandaloneRouteFallback from "@/components/routing/StandaloneRouteFallback";

describe("LazyRoute", () => {
  it("shows the skeleton fallback while the chunk loads, then the page", async () => {
    let release: (module: { default: () => ReactElement }) => void = () => {};
    const Page = lazy(
      () => new Promise<{ default: () => ReactElement }>((resolve) => { release = resolve; }),
    );

    render(
      <LazyRoute fallback={<StandaloneRouteFallback />}>
        <Page />
      </LazyRoute>,
    );

    expect(screen.getByLabelText("Loading")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("Loaded page")).not.toBeInTheDocument();

    release({ default: () => <p>Loaded page</p> });

    expect(await screen.findByText("Loaded page")).toBeInTheDocument();
    expect(screen.queryByLabelText("Loading")).not.toBeInTheDocument();
  });
});
