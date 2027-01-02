import { configureStore } from "@reduxjs/toolkit";
import api from "@platform/core/lib/api";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import { foodLogApi } from "../../store/foodLogApi";
import "../../store/dishesApi";
import "../../store/mediaApi";
import "../../store/placesApi";
import "../../store/searchApi";
import "../../store/visitsApi";

/** One request the app made, as the server saw it. */
export interface SeenRequest {
  method: string;
  url: string;
  params: Record<string, unknown> | undefined;
  data: unknown;
}

export interface FakeAnswer {
  status: number;
  data?: unknown;
  headers?: Record<string, string>;
}

export type Handler = (request: SeenRequest) => FakeAnswer;

const seen: SeenRequest[] = [];
let handler: Handler = () => ({ status: 404 });

function parsedBody(config: InternalAxiosRequestConfig): unknown {
  return typeof config.data === "string" ? (JSON.parse(config.data) as unknown) : config.data;
}

const adapter: AxiosAdapter = async (config) => {
  const request: SeenRequest = {
    method: (config.method ?? "get").toUpperCase(),
    url: config.url ?? "",
    params: config.params as Record<string, unknown> | undefined,
    data: parsedBody(config),
  };
  seen.push(request);
  const answer = handler(request);
  const response = { data: answer.data ?? null, status: answer.status, statusText: "", headers: answer.headers ?? {}, config };
  if (answer.status >= 400) throw new AxiosError(`Request failed with status code ${answer.status}`, "ERR_BAD_REQUEST", config, null, response);
  return response;
};

/** Points the platform's HTTP client at `handler` instead of a network. Call from beforeAll. */
export function installFakeServer(): void {
  configurePlatform({
    baseURL: "https://api.test",
    tokenStore: { get: () => null, set: () => {}, clear: () => {} },
    orgStore: { get: () => null },
    isOnLogin: () => false,
  });
  api.defaults.adapter = adapter;
}

export function serveWith(next: Handler): void {
  handler = next;
}

export function requestsSeen(): readonly SeenRequest[] {
  return seen;
}

export function forgetRequests(): void {
  seen.length = 0;
  handler = () => ({ status: 404 });
}

export function makeFoodLogStore() {
  return configureStore({
    reducer: { [foodLogApi.reducerPath]: foodLogApi.reducer },
    middleware: (getDefault) => getDefault().concat(foodLogApi.middleware),
  });
}

/** A server that makes an id for everything it is sent, and answers a second send of the same client_id with 200. */
export function recordingServer(): { handler: Handler; created: Map<string, string> } {
  const created = new Map<string, string>();
  const handle: Handler = (request) => {
    if (request.method !== "POST") return { status: 404 };
    const body = request.data;
    const clientId = body instanceof FormData ? String(body.get("client_id")) : (body as { client_id: string }).client_id;
    const replay = created.has(clientId);
    if (!replay) created.set(clientId, `srv-${clientId}`);
    return { status: replay ? 200 : 201, data: { id: created.get(clientId), client_id: clientId } };
  };
  return { handler: handle, created };
}
