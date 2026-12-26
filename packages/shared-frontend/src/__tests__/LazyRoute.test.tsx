import { lazy, useEffect, type ReactElement } from "react";
import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useParams } from "react-router-dom";
import { describe, expect, it } from "vitest";
import LazyRoute from "../components/routing/LazyRoute";
import AuthPageRouteFallback from "../components/routing/AuthPageRouteFallback";

describe("LazyRoute", () => {
  it("shows the skeleton fallback while the chunk loads, then the page", async () => {
    let release: (module: { default: () => ReactElement }) => void = () => {};
    const Page = lazy(
      () => new Promise<{ default: () => ReactElement }>((resolve) => { release = resolve; }),
    );

    render(
      <LazyRoute fallback={<AuthPageRouteFallback />}>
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

type PageModule = { default: () => ReactElement };

function deferredPage(): { Page: ReturnType<typeof lazy<() => ReactElement>>; release: (m: PageModule) => void } {
  let release: (m: PageModule) => void = () => {};
  const Page = lazy(() => new Promise<PageModule>((resolve) => { release = resolve; }));
  return { Page, release: (m) => release(m) };
}

describe("LazyRoute between routes", () => {
  it("shows the second page's fallback when navigating from one lazy page to another", async () => {
    const a = deferredPage();
    const b = deferredPage();
    const router = createMemoryRouter(
      [
        { path: "/a", element: <LazyRoute fallback={<p>Loading A</p>}><a.Page /></LazyRoute> },
        { path: "/b", element: <LazyRoute fallback={<p>Loading B</p>}><b.Page /></LazyRoute> },
      ],
      { initialEntries: ["/a"] },
    );
    render(<RouterProvider router={router} />);
    a.release({ default: () => <p>Page A</p> });
    expect(await screen.findByText("Page A")).toBeInTheDocument();

    await act(async () => { await router.navigate("/b"); });

    expect(screen.getByText("Loading B")).toBeInTheDocument();
    expect(screen.queryByText("Page A")).not.toBeInTheDocument();
    b.release({ default: () => <p>Page B</p> });
    expect(await screen.findByText("Page B")).toBeInTheDocument();
  });

  it("keeps the page mounted when only the route params change", async () => {
    let mounts = 0;
    function Detail() {
      useEffect(() => { mounts += 1; }, []);
      return <p>Detail {useParams().id}</p>;
    }
    const Page = lazy(() => Promise.resolve({ default: Detail }));
    const router = createMemoryRouter(
      [{ path: "/items/:id", element: <LazyRoute fallback={<p>Loading</p>}><Page /></LazyRoute> }],
      { initialEntries: ["/items/1"] },
    );
    render(<RouterProvider router={router} />);
    expect(await screen.findByText("Detail 1")).toBeInTheDocument();

    await act(async () => { await router.navigate("/items/2"); });

    expect(await screen.findByText("Detail 2")).toBeInTheDocument();
    expect(mounts).toBe(1);
  });
});
