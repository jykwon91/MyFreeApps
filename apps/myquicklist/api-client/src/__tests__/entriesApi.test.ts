import { configureStore } from "@reduxjs/toolkit";
import api from "@platform/core/lib/api";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { entriesApi } from "../store/entriesApi";
import type { Entry } from "../types/entry/entry";
import type { EntryListPage } from "../types/entry/entry-list-page";
import { APPS, GROCERIES, WATCH, entryOf } from "./fixtures/quickListFixtures";

type Answer = (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>;

const answers = new Map<string, Answer>();
const sent: string[] = [];

function keyOf(config: InternalAxiosRequestConfig): string {
  return `${(config.method ?? "get").toUpperCase()} ${config.url}`;
}

const adapter: AxiosAdapter = (config) => {
  const key = keyOf(config);
  sent.push(key);
  const answer = answers.get(key);
  if (!answer) throw new Error(`no answer for ${key}`);
  return answer(config);
};

function ok(config: InternalAxiosRequestConfig, data: unknown, status = 200): AxiosResponse {
  return { data, status, statusText: "OK", headers: {}, config };
}

function page(items: Entry[]): EntryListPage {
  return { items, has_more: false, next_cursor: null };
}

/** An answer the test settles later: with a body, or with a 500. */
function held() {
  let settle: (config: InternalAxiosRequestConfig) => void = () => undefined;
  let refuse = false;
  let body: unknown = null;
  const answer: Answer = (config) =>
    new Promise((resolve, reject) => {
      settle = () => {
        if (!refuse) return resolve(ok(config, body));
        const response = ok(config, { detail: "boom" }, 500);
        reject(new AxiosError("Request failed with status code 500", "ERR_BAD_RESPONSE", config, null, response));
      };
    });
  return {
    answer,
    succeed: (data: unknown) => {
      body = data;
      settle({} as InternalAxiosRequestConfig);
    },
    fail: () => {
      refuse = true;
      settle({} as InternalAxiosRequestConfig);
    },
  };
}

function makeStore() {
  return configureStore({
    // entriesApi is baseApi with these endpoints injected, typed with them.
    reducer: { [entriesApi.reducerPath]: entriesApi.reducer },
    middleware: (getDefault) => getDefault().concat(entriesApi.middleware),
  });
}

type Store = ReturnType<typeof makeStore>;

function recent(store: Store): Entry[] {
  return entriesApi.endpoints.getRecentEntries.select()(store.getState()).data?.items ?? [];
}

async function serveRecent(store: Store, items: Entry[]) {
  answers.set("GET /entries", async (config) => ok(config, page(items)));
  await store.dispatch(entriesApi.endpoints.getRecentEntries.initiate(undefined, { forceRefetch: true }));
}

beforeAll(() => {
  configurePlatform({
    baseURL: "https://api.test",
    tokenStore: { get: () => null, set: () => {}, clear: () => {} },
    orgStore: { get: () => null },
    isOnLogin: () => false,
  });
  api.defaults.adapter = adapter;
});

let store: Store;

beforeEach(() => {
  answers.clear();
  sent.length = 0;
  store = makeStore();
});

describe("a refused move", () => {
  it("puts the note back by id after a reload landed meanwhile, and reloads", async () => {
    const a = entryOf({ id: "a", client_id: "ca", list_id: APPS.id, category_status: "sorted" });
    const b = entryOf({ id: "b", client_id: "cb", list_id: APPS.id, category_status: "sorted" });
    const c = entryOf({ id: "c", client_id: "cc", list_id: APPS.id, category_status: "sorted" });
    await serveRecent(store, [b, a]);
    const patch = held();
    answers.set("PATCH /entries/a", patch.answer);

    const move = store.dispatch(entriesApi.endpoints.updateEntry.initiate({ id: "a", changes: { list_id: GROCERIES.id } }));
    expect(recent(store).find((entry) => entry.id === "a")?.list_id).toBe(GROCERIES.id);
    await serveRecent(store, [c, b, { ...a, list_id: GROCERIES.id }]);
    const reads = sent.filter((key) => key === "GET /entries").length;

    patch.fail();
    await move;

    expect(recent(store).map((entry) => entry.id)).toEqual(["c", "b", "a"]);
    expect(recent(store).find((entry) => entry.id === "a")?.list_id).toBe(APPS.id);
    expect(recent(store).find((entry) => entry.id === "b")).toEqual(b);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(sent.filter((key) => key === "GET /entries").length).toBeGreaterThan(reads);
  });
});

describe("capturing", () => {
  it("drops only the unsaved row when the save fails after a reload, keeping newer rows", async () => {
    const a = entryOf({ id: "a", client_id: "ca", category_status: "sorted", list_id: APPS.id });
    await serveRecent(store, [a]);
    const post = held();
    answers.set("POST /entries", post.answer);

    const save = store.dispatch(
      entriesApi.endpoints.captureEntry.initiate({ text: "x", client_id: "cx", captured_at: "2026-12-27T12:00:00Z" }),
    );
    expect(recent(store).map((entry) => entry.client_id)).toEqual(["cx", "ca"]);
    const y = entryOf({ id: "y", client_id: "cy", category_status: "pending" });
    await serveRecent(store, [y, a]);

    post.fail();
    await save;
    expect(recent(store).map((entry) => entry.id)).toEqual(["y", "a"]);
  });

  it("adds the saved note by client_id when a reload dropped its unsaved row, without duplicating it", async () => {
    await serveRecent(store, []);
    const post = held();
    answers.set("POST /entries", post.answer);
    const save = store.dispatch(
      entriesApi.endpoints.captureEntry.initiate({ text: "x", client_id: "cx", captured_at: "2026-12-27T12:00:00Z" }),
    );
    await serveRecent(store, []);
    expect(recent(store)).toEqual([]);

    answers.set("GET /entries", async (config) => ok(config, page([])));
    post.succeed(entryOf({ id: "x", client_id: "cx", text: "x" }));
    await save;
    expect(recent(store).map((entry) => entry.id)).toEqual(["x"]);
  });
});

async function peek(store: Store, items: Entry[]) {
  answers.set("GET /entries", async (config) => ok(config, page(items)));
  await store.dispatch(entriesApi.endpoints.peekEntries.initiate({ listing: {}, limit: 10 }));
}

describe("a poll", () => {
  const T0 = "2026-12-27T10:00:00Z";
  const T1 = "2026-12-27T10:00:05Z";

  it("is ignored when its copy is older than the cached one", async () => {
    const ticked = entryOf({ id: "a", client_id: "ca", list_id: GROCERIES.id, category_status: "sorted", done: true, updated_at: T1 });
    await serveRecent(store, [ticked]);
    await peek(store, [{ ...ticked, done: false, updated_at: T0 }]);
    expect(recent(store)[0]?.done).toBe(true);
  });

  it("is applied when its copy is newer", async () => {
    const pending = entryOf({ id: "a", client_id: "ca", category_status: "pending", updated_at: T0 });
    await serveRecent(store, [pending]);
    await peek(store, [{ ...pending, category_status: "sorted", list_id: APPS.id, updated_at: T1 }]);
    expect(recent(store)[0]).toMatchObject({ category_status: "sorted", list_id: APPS.id });
  });

  it("skips a note whose save is still in flight, and the save's answer then stands", async () => {
    const note = entryOf({ id: "a", client_id: "ca", list_id: GROCERIES.id, category_status: "sorted", updated_at: T0 });
    await serveRecent(store, [note]);
    const patch = held();
    answers.set("PATCH /entries/a", patch.answer);
    const tick = store.dispatch(entriesApi.endpoints.updateEntry.initiate({ id: "a", changes: { done: true } }));

    await peek(store, [{ ...note, done: false, updated_at: T1 }]);
    expect(recent(store)[0]?.done).toBe(true);

    answers.set("GET /entries", async (config) => ok(config, page([{ ...note, done: true, updated_at: T1 }])));
    patch.succeed({ ...note, done: true, updated_at: T1 });
    await tick;
    expect(recent(store)[0]?.done).toBe(true);
  });
});

describe("two quick changes to one note", () => {
  it("undoes only the refused save's field when it fails after a later one succeeded", async () => {
    const note = entryOf({ id: "a", client_id: "ca", list_id: WATCH.id, category_status: "sorted" });
    await serveRecent(store, [note]);
    const first = held();
    answers.set("PATCH /entries/a", first.answer);
    const tick = store.dispatch(entriesApi.endpoints.updateEntry.initiate({ id: "a", changes: { done: true } }));

    answers.set("PATCH /entries/a", async (config) => ok(config, { ...note, consume_tag: "movie" }));
    await store.dispatch(entriesApi.endpoints.updateEntry.initiate({ id: "a", changes: { consume_tag: "movie" } }));

    answers.set("GET /entries", async (config) => ok(config, page([{ ...note, consume_tag: "movie" }])));
    first.fail();
    await tick;
    expect(recent(store)[0]).toMatchObject({ done: false, consume_tag: "movie" });
  });
});

describe("a refused move after a later move succeeded", () => {
  it("leaves the note on the later list with that move's status", async () => {
    const note = entryOf({ id: "a", client_id: "ca", list_id: APPS.id, category_status: "sorted" });
    await serveRecent(store, [note]);
    const toGroceries = held();
    answers.set("PATCH /entries/a", toGroceries.answer);
    const first = store.dispatch(entriesApi.endpoints.updateEntry.initiate({ id: "a", changes: { list_id: GROCERIES.id } }));

    const onWatch = { ...note, list_id: WATCH.id, category_status: "corrected" as const };
    answers.set("PATCH /entries/a", async (config) => ok(config, onWatch));
    await store.dispatch(entriesApi.endpoints.updateEntry.initiate({ id: "a", changes: { list_id: WATCH.id } }));

    answers.set("GET /entries", async (config) => ok(config, page([onWatch])));
    toGroceries.fail();
    await first;
    expect(recent(store)[0]).toMatchObject({ list_id: WATCH.id, category_status: "corrected" });
  });
});
