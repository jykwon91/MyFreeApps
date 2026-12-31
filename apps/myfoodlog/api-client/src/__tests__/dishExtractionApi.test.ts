import { configureStore } from "@reduxjs/toolkit";
import api from "@platform/core/lib/api";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dishExtractionApi } from "../store/dishExtractionApi";
import type { DishExtractionResponse } from "../types/dish-extraction/dish-extraction-response";
import { extractionErrorCodeOf } from "../utils/extractionErrorCodeOf";

const sent: InternalAxiosRequestConfig[] = [];
let answer: (config: InternalAxiosRequestConfig) => { status: number; data: unknown };

const adapter: AxiosAdapter = async (config) => {
  sent.push(config);
  const { status, data } = answer(config);
  const response = { data, status, statusText: "", headers: {}, config };
  if (status >= 400) throw new AxiosError(`Request failed with status code ${status}`, "ERR_BAD_REQUEST", config, null, response);
  return response;
};

function makeStore() {
  return configureStore({
    reducer: { [dishExtractionApi.reducerPath]: dishExtractionApi.reducer },
    middleware: (getDefault) => getDefault().concat(dishExtractionApi.middleware),
  });
}

const RESULT: DishExtractionResponse = {
  dishes: [{ name: "Al pastor tacos", reaction: "loved", order_again: true }],
  would_return: "loved",
  notes: null,
};

beforeAll(() => {
  configurePlatform({
    baseURL: "https://api.test",
    tokenStore: { get: () => null, set: () => {}, clear: () => {} },
    orgStore: { get: () => null },
    isOnLogin: () => false,
  });
  api.defaults.adapter = adapter;
});

beforeEach(() => {
  sent.length = 0;
});

describe("extractDishes", () => {
  it("posts the transcript and place name to /visits/extract-dishes and returns the suggestions", async () => {
    answer = () => ({ status: 200, data: RESULT });
    const store = makeStore();

    const outcome = await store.dispatch(
      dishExtractionApi.endpoints.extractDishes.initiate({ transcript: "The tacos were great", place_name: "Taco Corner" }),
    );

    expect(outcome).toMatchObject({ data: RESULT });
    expect(sent).toHaveLength(1);
    expect(sent[0].method?.toUpperCase()).toBe("POST");
    expect(sent[0].url).toBe("/visits/extract-dishes");
    expect(JSON.parse(String(sent[0].data))).toEqual({ transcript: "The tacos were great", place_name: "Taco Corner" });
  });

  it("surfaces the stable code of a refusal so a screen can branch on it", async () => {
    answer = () => ({
      status: 429,
      data: { detail: { code: "daily_cap_reached", message: "Daily dish extraction limit reached" } },
    });
    const store = makeStore();

    const outcome = await store.dispatch(dishExtractionApi.endpoints.extractDishes.initiate({ transcript: "x" }));

    expect("error" in outcome && outcome.error).toMatchObject({ status: 429 });
    expect("error" in outcome ? extractionErrorCodeOf(outcome.error) : null).toBe("daily_cap_reached");
  });
});
