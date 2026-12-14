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
    const data = config.method === "get" ? { items: [{ id: "p-1" }, { id: "p-2" }], total: 2 } : {};
    return Promise.resolve({ data, status, statusText: "", headers: {}, config });
  };
  api.defaults.adapter = adapter;
});

beforeEach(() => {
  sent.length = 0;
  failReads = false;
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
});
