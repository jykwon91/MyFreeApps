import type { HttpErrorShape } from "../../types/http/httpErrorShape";

/** Status, `detail` and Retry-After from an axios rejection; all empty for anything else. */
export function readHttpError(err: unknown): HttpErrorShape {
  const empty: HttpErrorShape = { status: undefined, detail: null, retryAfter: null };
  if (typeof err !== "object" || err === null) return empty;
  const response = (err as { response?: unknown }).response;
  if (typeof response !== "object" || response === null) return empty;
  const r = response as { status?: unknown; data?: unknown; headers?: unknown };
  const status = typeof r.status === "number" ? r.status : undefined;
  const data = r.data as { detail?: unknown } | null | undefined;
  const detail = typeof data?.detail === "string" ? data.detail : null;
  return { status, detail, retryAfter: retryAfterHeader(r.headers) };
}

function retryAfterHeader(headers: unknown): string | null {
  if (typeof headers !== "object" || headers === null) return null;
  const h = headers as { get?: (name: string) => unknown; [key: string]: unknown };
  const value = typeof h.get === "function" ? h.get("retry-after") : (h["retry-after"] ?? h["Retry-After"]);
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return null;
}

/** Seconds to wait from a Retry-After value (delta-seconds or an HTTP date), or null when unusable. */
export function parseRetryAfter(value: string | null, now: number = Date.now()): number | null {
  if (value === null || value.trim() === "") return null;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const at = Date.parse(trimmed);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.ceil((at - now) / 1000));
}
