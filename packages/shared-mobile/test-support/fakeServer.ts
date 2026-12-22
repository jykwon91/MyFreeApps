import api from "@platform/core/lib/api";
import { CanceledError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import type { Cancellation } from "./types/Cancellation";
import type { FakeReply } from "./types/FakeReply";
import type { FakeParams } from "./types/FakeParams";
import type { FakeRoute } from "./types/FakeRoute";
import { tokens } from "./storedSession";
import type { SentRequest } from "./types/SentRequest";

function bodyOf(config: InternalAxiosRequestConfig): Record<string, unknown> {
  const raw: unknown = config.data;
  return typeof raw === "string" && raw !== "" ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

/** As the backend always can for a phone's session; a test that needs another answer routes it itself. */
const REFRESH: Record<string, FakeRoute> = { "POST /auth/mobile/refresh": () => ({ status: 200, data: tokens(1) }) };

function cancellation(config: InternalAxiosRequestConfig): Cancellation {
  const { signal } = config;
  let onAbort: () => void = () => undefined;
  const rejected = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(new CanceledError(undefined, config));
    signal?.addEventListener?.("abort", onAbort, { once: true });
  });
  return { rejected, dispose: () => signal?.removeEventListener?.("abort", onAbort) };
}

/**
 * Answers requests by "METHOD /path", and records each one. A refresh of the sign-in is answered unless
 * routed otherwise; anything else unrouted gets a 404.
 */
export function serve(routes: Record<string, FakeRoute>): SentRequest[] {
  const sent: SentRequest[] = [];
  const adapter: AxiosAdapter = async (config) => {
    // A request aborted before it is sent never reaches the server, as in axios.
    if (config.signal?.aborted) throw new CanceledError(undefined, config);
    const route = `${(config.method ?? "get").toUpperCase()} ${config.url ?? ""}`;
    const body = bodyOf(config);
    const params = (config.params ?? {}) as FakeParams;
    const authorization = config.headers.Authorization;
    const turnstileToken = config.headers["X-Turnstile-Token"];
    sent.push({
      route,
      body,
      params,
      authorization: typeof authorization === "string" ? authorization : undefined,
      turnstileToken: typeof turnstileToken === "string" ? turnstileToken : undefined,
      data: config.data,
    });
    const cancelled = cancellation(config);
    let reply: FakeReply | undefined;
    try {
      reply = await Promise.race([Promise.resolve((routes[route] ?? REFRESH[route])?.(body, params)), cancelled.rejected]);
    } finally {
      cancelled.dispose();
    }
    reply ??= { status: 404, data: { detail: "Not Found" } };
    const response: AxiosResponse = { data: reply.data ?? null, status: reply.status, statusText: "", headers: reply.headers ?? {}, config };
    if (reply.status < 400) return response;
    throw Object.assign(new Error(String(reply.status)), { config, response, isAxiosError: true });
  };
  api.defaults.adapter = adapter;
  return sent;
}
