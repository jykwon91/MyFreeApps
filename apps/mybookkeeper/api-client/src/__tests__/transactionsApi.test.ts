import api from "@platform/core/lib/api";
import { baseApi } from "@platform/core/store/baseApi";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { configureStore } from "@reduxjs/toolkit";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { TRANSACTION_PAGE_SIZE } from "../constants/transactionPaging";
import { transactionsApi } from "../store/transactionsApi";

const sent: InternalAxiosRequestConfig[] = [];
let rowsPerRequest: number[] = [];
/** How many rows every matching page says the filters match, across every page. */
let matchingRows = 0;

function makeStore() {
  return configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
  });
}

beforeAll(() => {
  configurePlatform({
    baseURL: "/api",
    tokenStore: { get: () => "token", set: () => {}, clear: () => {} },
    orgStore: { get: () => "w1" },
    isOnLogin: () => false,
  });
  const adapter: AxiosAdapter = (config) => {
    sent.push(config);
    const count = rowsPerRequest.shift() ?? 0;
    const rows = Array.from({ length: count }, (_, index) => ({ id: `${sent.length}-${index}` }));
    const offset = Number(new URLSearchParams(config.url?.split("?")[1]).get("offset") ?? 0);
    const total = Math.max(matchingRows, count);
    const data = config.url?.startsWith("/transactions/page") ? { items: rows, total, has_more: offset + count < total } : rows;
    return Promise.resolve({ data, status: 200, statusText: "", headers: {}, config });
  };
  api.defaults.adapter = adapter;
});

beforeEach(() => {
  sent.length = 0;
  rowsPerRequest = [];
  matchingRows = 0;
});

describe("listTransactionPages", () => {
  it("asks for the next page while the server says more match, and stops when it says none do", async () => {
    const store = makeStore();
    rowsPerRequest = [TRANSACTION_PAGE_SIZE, 3];
    matchingRows = TRANSACTION_PAGE_SIZE + 3;
    const initiate = transactionsApi.endpoints.listTransactionPages.initiate;

    const first = await store.dispatch(initiate({ to_review: true }));
    expect(first.hasNextPage).toBe(true);
    const second = await store.dispatch(initiate({ to_review: true }, { direction: "forward" }));

    expect(sent.map((request) => request.url)).toEqual([
      `/transactions/page?to_review=true&limit=${TRANSACTION_PAGE_SIZE}&offset=0`,
      `/transactions/page?to_review=true&limit=${TRANSACTION_PAGE_SIZE}&offset=${TRANSACTION_PAGE_SIZE}`,
    ]);
    expect(sent.every((request) => request.params === undefined)).toBe(true);
    expect(second.hasNextPage).toBe(false);
    expect(second.data?.pages.flatMap((page) => page.items)).toHaveLength(TRANSACTION_PAGE_SIZE + 3);
    expect(second.data?.pages[0]?.total).toBe(TRANSACTION_PAGE_SIZE + 3);
  });

  it("sends list filters as repeated keys, never as statuses[]", async () => {
    const store = makeStore();
    await store.dispatch(transactionsApi.endpoints.listTransactionPages.initiate({ statuses: ["pending", "approved"] }));

    expect(sent.map((request) => request.url)).toEqual([
      `/transactions/page?statuses=pending&statuses=approved&limit=${TRANSACTION_PAGE_SIZE}&offset=0`,
    ]);
  });
});

describe("property splits", () => {
  it("puts a split to the transaction and deletes it", async () => {
    const store = makeStore();
    await store.dispatch(transactionsApi.endpoints.setPropertySplit.initiate({ id: "t1", data: { even_across: ["p1", "p2", "p3"] } }));
    await store.dispatch(transactionsApi.endpoints.removePropertySplit.initiate("t1"));

    expect(sent.map((request) => `${request.method} ${request.url}`)).toEqual([
      "put /transactions/t1/property-splits",
      "delete /transactions/t1/property-splits",
    ]);
    expect(JSON.parse(String(sent[0]?.data))).toEqual({ even_across: ["p1", "p2", "p3"] });
  });
});

describe("listTransactions", () => {
  it("sends list filters as repeated keys, never as statuses[]", async () => {
    const store = makeStore();
    await store.dispatch(
      transactionsApi.endpoints.listTransactions.initiate({ statuses: ["pending", "approved"], sort_by: "amount", limit: 10 }),
    );

    expect(sent.map((request) => request.url)).toEqual(["/transactions?statuses=pending&statuses=approved&sort_by=amount&limit=10"]);
    expect(sent[0]?.params).toBeUndefined();
  });

  it("asks for the bare list with no filters", async () => {
    const store = makeStore();
    await store.dispatch(transactionsApi.endpoints.listTransactions.initiate({}));

    expect(sent.map((request) => request.url)).toEqual(["/transactions"]);
  });
});

describe("getTransactionPage", () => {
  it("asks for one page by limit and offset, with list filters as repeated keys", async () => {
    const store = makeStore();
    await store.dispatch(
      transactionsApi.endpoints.getTransactionPage.initiate({
        statuses: ["pending", "approved"],
        property_ids: ["p1", "unassigned"],
        sort_by: "property_id",
        sort_dir: "asc",
        limit: 25,
        offset: 50,
      }),
    );

    expect(sent.map((request) => request.url)).toEqual([
      "/transactions/page?statuses=pending&statuses=approved&property_ids=p1&property_ids=unassigned&sort_by=property_id&sort_dir=asc&limit=25&offset=50",
    ]);
  });
});

describe("getTransactionPage multi-column sort", () => {
  it("sends each sort key as a repeated param, most significant first", async () => {
    const store = makeStore();
    await store.dispatch(
      transactionsApi.endpoints.getTransactionPage.initiate({ sort: ["property_id:asc", "amount:desc"], limit: 25, offset: 0 }),
    );

    expect(sent.map((request) => request.url)).toEqual([
      "/transactions/page?sort=property_id%3Aasc&sort=amount%3Adesc&limit=25&offset=0",
    ]);
  });
});

describe("listTransactionSelection", () => {
  it("asks for every matching row with the same filters", async () => {
    const store = makeStore();
    await store.dispatch(transactionsApi.endpoints.listTransactionSelection.initiate({ categories: ["rent", "utilities"], vendor: "A&B" }));

    expect(sent.map((request) => request.url)).toEqual(["/transactions/selection?vendor=A%26B&categories=rent&categories=utilities"]);
  });
});

describe("property split writes", () => {
  it("show the saved row at once, in the open transaction, for a save and a removal", async () => {
    const store = makeStore();
    const open = store.dispatch(transactionsApi.endpoints.getTransaction.initiate("t1"));
    await open;
    const row = { id: "t1", property_splits: [] as unknown[] };
    const answers = [
      { ...row, property_splits: [{ property_id: "p1", amount: "60.00" }, { property_id: "p2", amount: "40.00" }] },
      row,
    ];
    const previous = api.defaults.adapter as AxiosAdapter;
    // The refetch a write triggers never answers, so only the write's own response can change what the screen reads.
    api.defaults.adapter = (config) =>
      config.method === "get" ? new Promise(() => undefined) : Promise.resolve({ data: answers.shift(), status: 200, statusText: "", headers: {}, config });
    const selectOpen = transactionsApi.endpoints.getTransaction.select("t1");
    const read = () => selectOpen(store.getState() as Parameters<typeof selectOpen>[0]).data as unknown as typeof row;

    await store.dispatch(
      transactionsApi.endpoints.setPropertySplit.initiate({ id: "t1", data: { shares: [{ property_id: "p1", amount: "60.00" }, { property_id: "p2", amount: "40.00" }] } }),
    );
    expect(read().property_splits).toHaveLength(2);

    await store.dispatch(transactionsApi.endpoints.removePropertySplit.initiate("t1"));
    expect(read().property_splits).toEqual([]);
    api.defaults.adapter = previous;
    open.unsubscribe();
  });
});
