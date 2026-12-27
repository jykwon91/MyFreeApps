/**
 * The People page picks its default filter from this visit's list, never from the list cached on the
 * last visit. Real store, real peopleApi and real RTK Query timing: on a cached entry the first render
 * has isFetching false, because the mount refetch starts only after it, so mocking the hook can't show this.
 */
import api from "@platform/core/lib/api";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { configureStore } from "@reduxjs/toolkit";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { AxiosAdapter } from "axios";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { peopleApi } from "@myjobhunter/api-client/store/peopleApi";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import People from "@/pages/People";

vi.mock("@/features/connections/ConnectionsImport", () => ({ default: () => null }));

function person(overrides: Partial<Person> & Pick<Person, "id" | "name">): Person {
  return {
    user_id: "u1",
    company_id: "c1",
    company_name: "Acme",
    application_id: null,
    title: null,
    email: null,
    linkedin_url: null,
    role: null,
    notes: null,
    connection_note: null,
    follow_up_message: null,
    status: "to_contact",
    status_changed_at: null,
    next_follow_up_on: null,
    follow_up_due: false,
    is_first_degree: false,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
    ...overrides,
  };
}

// Last visit nobody was due, so the cached default would be "To contact"; now Sam is due.
const CACHED = [person({ id: "p1", name: "Ada Byron" })];
const FRESH = [person({ id: "p1", name: "Ada Byron" }), person({ id: "p2", name: "Sam Lee", status: "requested", follow_up_due: true })];

type Reply = { items: Person[]; total: number };
let answers: Array<(reply: Reply) => void> = [];

function body(items: Person[]): Reply {
  return { items, total: items.length };
}

beforeAll(() => {
  configurePlatform({
    baseURL: "/api",
    tokenStore: { get: () => "token", set: () => {}, clear: () => {} },
    orgStore: { get: () => null },
    isOnLogin: () => false,
  });
  // Every GET /people waits until the test answers it, like a slow network.
  const adapter: AxiosAdapter = (config) =>
    new Promise((resolve) => {
      answers.push((reply) => resolve({ data: reply, status: 200, statusText: "", headers: {}, config }));
    });
  api.defaults.adapter = adapter;
});

beforeEach(() => {
  answers = [];
});

function makeStore() {
  return configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
}

/** The list as an earlier visit left it: cached in the store with nobody subscribed. */
async function storeWithCachedList() {
  const store = makeStore();
  const earlier = store.dispatch(peopleApi.endpoints.listPeople.initiate());
  await waitFor(() => expect(answers).toHaveLength(1));
  answers[0](body(CACHED));
  await earlier;
  earlier.unsubscribe();
  answers = [];
  return store;
}

function renderPeople(store: ReturnType<typeof makeStore>) {
  render(
    <Provider store={store}>
      <MemoryRouter>
        <People />
      </MemoryRouter>
    </Provider>,
  );
}

describe("People default filter", () => {
  it("shows the skeleton, not the cached list, until this visit's list arrives, then opens on Due", async () => {
    const store = await storeWithCachedList();
    renderPeople(store);

    expect(screen.getByRole("status")).toHaveTextContent(MESSAGES.loading);
    expect(screen.queryByText("Ada Byron")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: MESSAGES.filtersLabel })).not.toBeInTheDocument();

    await waitFor(() => expect(answers).toHaveLength(1));
    await act(async () => answers[0](body(FRESH)));

    expect(await screen.findByText("Sam Lee")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Due/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^To contact/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("keeps the chosen filter and the list on screen through a later background refetch", async () => {
    const store = await storeWithCachedList();
    renderPeople(store);
    await waitFor(() => expect(answers).toHaveLength(1));
    await act(async () => answers[0](body(FRESH)));
    await screen.findByText("Sam Lee");

    fireEvent.click(screen.getByRole("button", { name: /^To contact/ }));
    expect(await screen.findByText("Ada Byron")).toBeInTheDocument();

    void act(() => {
      void store.dispatch(peopleApi.endpoints.listPeople.initiate(undefined, { forceRefetch: true }));
    });
    await waitFor(() => expect(answers).toHaveLength(2));

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^To contact/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Ada Byron")).toBeInTheDocument();
    await act(async () => answers[1](body(FRESH)));
  });
});
