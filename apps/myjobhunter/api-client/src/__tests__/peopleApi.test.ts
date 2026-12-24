/**
 * The /people endpoints, driven through the real slice with a fake axios adapter: what they
 * send, and that the company's list refetches after a write.
 */
import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { configureStore } from "@reduxjs/toolkit";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import "../store/applicationsApi";
import { peopleApi } from "../store/peopleApi";

const sent: InternalAxiosRequestConfig[] = [];
let failReads = false;
let patchReply: unknown = {};
/** What each draft request is answered with, in the order they are sent. */
let draftTexts: string[] = [];
/** Holds the answer to the draft request sent in the same position until the test opens its gate. */
let draftGates: (Promise<void> | undefined)[] = [];

function makeStore() {
  return configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
}

type Store = ReturnType<typeof makeStore>;

async function settle(store: Store) {
  await Promise.all(store.dispatch(baseApi.util.getRunningQueriesThunk()));
}

const listReads = () => sent.filter((config) => config.method === "get" && config.url === "/people");
const cached = (store: Store) =>
  peopleApi.endpoints.listCompanyPeople.select("c-1")(store.getState() as never).data;

beforeAll(() => {
  configurePlatform({
    baseURL: "/api",
    tokenStore: { get: () => "token", set: () => {}, clear: () => {} },
    orgStore: { get: () => null },
    isOnLogin: () => false,
  });
  const adapter: AxiosAdapter = (config) => {
    sent.push(config);
    if (config.method === "get" && failReads) return Promise.reject(new Error("offline"));
    const status = config.method === "delete" ? 204 : config.method === "post" ? 201 : 200;
    const data = config.method === "get" ? { items: [{ id: "p-1" }, { id: "p-2" }], total: 2 } : config.method === "patch" ? patchReply : config.method === "post" && config.url?.endsWith("/draft") ? { text: draftTexts.shift() ?? "" } : {};
    const reply = { data, status, statusText: "", headers: {}, config };
    const gate = config.method === "post" && config.url?.endsWith("/draft") ? draftGates.shift() : undefined;
    return gate ? gate.then(() => reply) : Promise.resolve(reply);
  };
  api.defaults.adapter = adapter;
});

beforeEach(() => {
  sent.length = 0;
  failReads = false;
  patchReply = {};
  draftTexts = [];
  draftGates = [];
});

async function primed(): Promise<Store> {
  const store = makeStore();
  store.dispatch(peopleApi.endpoints.listCompanyPeople.initiate("c-1"));
  await settle(store);
  sent.length = 0;
  return store;
}

describe("peopleApi", () => {
  it("asks for one company's people", async () => {
    const store = makeStore();
    store.dispatch(peopleApi.endpoints.listCompanyPeople.initiate("c-1"));
    await settle(store);
    expect(listReads().map((config) => config.params)).toEqual([{ company_id: "c-1" }]);
  });

  it("posts a person, then refetches the list", async () => {
    const store = await primed();
    const body = { company_id: "c-1", name: "Sam" };
    await store.dispatch(peopleApi.endpoints.createPerson.initiate(body));
    await settle(store);
    const post = sent.find((config) => config.method === "post");
    expect(post?.url).toBe("/people");
    expect(JSON.parse(String(post?.data))).toEqual(body);
    expect(listReads()).toHaveLength(1);
  });

  it("patches a person, then refetches the list", async () => {
    const store = await primed();
    await store.dispatch(peopleApi.endpoints.updatePerson.initiate({ id: "p-1", patch: { title: null } }));
    await settle(store);
    const patch = sent.find((config) => config.method === "patch");
    expect(patch?.url).toBe("/people/p-1");
    expect(JSON.parse(String(patch?.data))).toEqual({ title: null });
    expect(listReads()).toHaveLength(1);
  });

  it("takes a deleted person off the list even when the reload fails", async () => {
    const store = await primed();
    failReads = true;
    await store.dispatch(peopleApi.endpoints.deletePerson.initiate({ id: "p-1", companyId: "c-1" }));
    await settle(store);
    expect(sent.find((config) => config.method === "delete")?.url).toBe("/people/p-1");
    expect(cached(store)).toEqual({ items: [{ id: "p-2" }], total: 1 });
  });

  it("takes a deleted person off the full list and the due list too, even when the reload fails", async () => {
    const store = makeStore();
    store.dispatch(peopleApi.endpoints.listPeople.initiate());
    store.dispatch(peopleApi.endpoints.listDuePeople.initiate());
    await settle(store);

    failReads = true;
    await store.dispatch(peopleApi.endpoints.deletePerson.initiate({ id: "p-1", companyId: "c-1" }));
    await settle(store);

    const state = store.getState() as never;
    expect(peopleApi.endpoints.listPeople.select()(state).data).toEqual({ items: [{ id: "p-2" }], total: 1 });
    expect(peopleApi.endpoints.listDuePeople.select()(state).data).toEqual({ items: [{ id: "p-2" }], total: 1 });
  });

  it("asks for a draft, then refetches the list that holds it", async () => {
    const store = await primed();
    const request = { kind: "connection_note" as const };
    await store.dispatch(peopleApi.endpoints.draftPersonMessage.initiate({ id: "p-1", request }));
    await settle(store);
    const post = sent.find((config) => config.method === "post");
    expect(post?.url).toBe("/people/p-1/draft");
    expect(JSON.parse(String(post?.data))).toEqual(request);
    expect(listReads()).toHaveLength(1);
  });

  describe("after a draft is written", () => {
    const request = { kind: "connection_note" as const };
    const state = (store: Store) => store.getState() as never;

    async function primedLists(store: Store) {
      for (const name of ["listPeople", "listDuePeople"] as const) store.dispatch(peopleApi.endpoints[name].initiate());
      store.dispatch(peopleApi.endpoints.getPerson.initiate("p-1"));
      await settle(store);
    }

    it("puts the text on the person in the full list, the due list and their own entry, even when the reload fails", async () => {
      const store = makeStore();
      await primedLists(store);
      draftTexts = ["Hello"];
      failReads = true;

      await store.dispatch(peopleApi.endpoints.draftPersonMessage.initiate({ id: "p-1", request }));
      await settle(store);

      expect(peopleApi.endpoints.listPeople.select()(state(store)).data?.items[0]).toEqual({ id: "p-1", connection_note: "Hello" });
      expect(peopleApi.endpoints.listDuePeople.select()(state(store)).data?.items[0]).toEqual({ id: "p-1", connection_note: "Hello" });
      expect(peopleApi.endpoints.getPerson.select("p-1")(state(store)).data).toMatchObject({ connection_note: "Hello" });
      expect(peopleApi.endpoints.listPeople.select()(state(store)).data?.items[1]).toEqual({ id: "p-2" });
    });

    it("leaves every list alone when the draft fails, with the reload failing too so nothing else rewrites them", async () => {
      const store = makeStore();
      await primedLists(store);
      store.dispatch(peopleApi.endpoints.listCompanyPeople.initiate("c-1"));
      await settle(store);
      failReads = true;
      const adapter = api.defaults.adapter;
      let posts = 0;
      api.defaults.adapter = (config) => {
        if (config.method !== "post") return (adapter as AxiosAdapter)(config);
        posts += 1;
        return Promise.reject(new Error("model failed"));
      };
      try {
        await store.dispatch(peopleApi.endpoints.draftPersonMessage.initiate({ id: "p-1", request }));
        await settle(store);
      } finally {
        api.defaults.adapter = adapter;
      }

      expect(posts).toBe(1);
      expect(peopleApi.endpoints.listPeople.select()(state(store)).data?.items[0]).toEqual({ id: "p-1" });
      expect(peopleApi.endpoints.listDuePeople.select()(state(store)).data?.items[0]).toEqual({ id: "p-1" });
      expect(peopleApi.endpoints.listCompanyPeople.select("c-1")(state(store)).data?.items[0]).toEqual({ id: "p-1" });
      expect(peopleApi.endpoints.getPerson.select("p-1")(state(store)).data?.connection_note).toBeUndefined();
    });

    it("puts the text on the person in every company's list that is cached", async () => {
      const store = makeStore();
      for (const companyId of ["c-1", "c-2"]) store.dispatch(peopleApi.endpoints.listCompanyPeople.initiate(companyId));
      await settle(store);
      draftTexts = ["Hello"];
      failReads = true;

      await store.dispatch(peopleApi.endpoints.draftPersonMessage.initiate({ id: "p-1", request }));
      await settle(store);

      for (const companyId of ["c-1", "c-2"]) {
        expect(peopleApi.endpoints.listCompanyPeople.select(companyId)(state(store)).data?.items[0]).toEqual({ id: "p-1", connection_note: "Hello" });
      }
    });

    it("puts a follow-up where the follow-up goes", async () => {
      const store = makeStore();
      await primedLists(store);
      draftTexts = ["Thanks"];
      failReads = true;

      await store.dispatch(peopleApi.endpoints.draftPersonMessage.initiate({ id: "p-1", request: { kind: "follow_up" } }));
      await settle(store);

      expect(peopleApi.endpoints.listPeople.select()(state(store)).data?.items[0]).toEqual({ id: "p-1", follow_up_message: "Thanks" });
    });

    it("drops the answer to a request that arrives after a newer one has started", async () => {
      const store = makeStore();
      await primedLists(store);
      draftTexts = ["First", "Second"];
      let release: () => void = () => undefined;
      draftGates = [new Promise<void>((resolve) => { release = resolve; })];
      failReads = true;

      const first = store.dispatch(peopleApi.endpoints.draftPersonMessage.initiate({ id: "p-1", request }));
      await store.dispatch(peopleApi.endpoints.draftPersonMessage.initiate({ id: "p-1", request }));
      release();
      await first;
      await settle(store);

      expect(peopleApi.endpoints.listPeople.select()(state(store)).data?.items[0]).toEqual({ id: "p-1", connection_note: "Second" });
    });
  });

  it.each([
    ["listPeople", undefined],
    ["listDuePeople", { due: true }],
  ] as const)("reads %s and reloads it after a status change", async (name, params) => {
    const store = makeStore();
    store.dispatch(peopleApi.endpoints[name].initiate());
    await settle(store);
    expect(listReads().map((config) => config.params)).toEqual([params]);
    sent.length = 0;

    await store.dispatch(peopleApi.endpoints.updatePerson.initiate({ id: "p-1", patch: { status: "requested" } }));
    await settle(store);

    expect(listReads()).toHaveLength(1);
  });

  describe("after a status change", () => {
    const saved = { id: "p-1", company_id: "c-1", status: "messaged", follow_up_due: false };

    async function changeWithReloadsFailing(store: Store) {
      patchReply = saved;
      failReads = true;
      await store.dispatch(peopleApi.endpoints.updatePerson.initiate({ id: "p-1", patch: { status: "messaged" } }));
      await settle(store);
    }

    it("shows the saved person in the company's list and the full list, in place, even when the reload fails", async () => {
      const store = await primed();
      store.dispatch(peopleApi.endpoints.listPeople.initiate());
      await settle(store);

      await changeWithReloadsFailing(store);

      expect(cached(store)).toEqual({ items: [saved, { id: "p-2" }], total: 2 });
      expect(peopleApi.endpoints.listPeople.select()(store.getState() as never).data).toEqual({ items: [saved, { id: "p-2" }], total: 2 });
    });

    it("takes the person off the due list once they are no longer due, and keeps them while they are", async () => {
      const store = makeStore();
      store.dispatch(peopleApi.endpoints.listDuePeople.initiate());
      await settle(store);

      await changeWithReloadsFailing(store);
      expect(peopleApi.endpoints.listDuePeople.select()(store.getState() as never).data).toEqual({ items: [{ id: "p-2" }], total: 1 });

      patchReply = { ...saved, follow_up_due: true };
      failReads = false;
      const kept = makeStore();
      kept.dispatch(peopleApi.endpoints.listDuePeople.initiate());
      await settle(kept);
      failReads = true;
      await kept.dispatch(peopleApi.endpoints.updatePerson.initiate({ id: "p-1", patch: { next_follow_up_on: "2026-01-01" } }));
      await settle(kept);
      expect(peopleApi.endpoints.listDuePeople.select()(kept.getState() as never).data?.items[0]).toEqual({ ...saved, follow_up_due: true });
    });

    it("leaves the lists alone when the change is refused", async () => {
      const store = await primed();
      const adapter = api.defaults.adapter;
      api.defaults.adapter = (config) => (config.method === "patch" ? Promise.reject(new Error("refused")) : (adapter as AxiosAdapter)(config));
      try {
        await store.dispatch(peopleApi.endpoints.updatePerson.initiate({ id: "p-1", patch: { status: "messaged" } }));
        await settle(store);
      } finally {
        api.defaults.adapter = adapter;
      }
      expect(cached(store)).toEqual({ items: [{ id: "p-1" }, { id: "p-2" }], total: 2 });
    });
  });
});
