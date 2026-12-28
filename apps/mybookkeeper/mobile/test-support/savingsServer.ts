import type { SavingsIdea } from "@mybookkeeper/api-client/types/savings/savings-idea";
import type { SavingsOverview } from "@mybookkeeper/api-client/types/savings/savings-overview";
import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { failedBody } from "./failedBody";

export interface SavingsRequest {
  method: string;
  url: string;
  body: unknown;
}

export interface SavingsServer {
  overview: SavingsOverview;
  /** Fails reads with this status. */
  failReadsWith: number | null;
  /** Fails writes with this status (a 0 sends no answer at all). */
  failWritesWith: number | null;
  /** Written with this detail in the failure body. */
  failureDetail: string;
  /** "unknown" lists no workspace, so the member's role can't be told. */
  role: "owner" | "viewer" | "unknown";
  reads: number;
  writes: SavingsRequest[];
  /** Reads stay unanswered until `releaseReads`. */
  holdReads: () => void;
  releaseReads: () => void;
  /** Writes stay unanswered until `releaseWrites`. */
  holdWrites: () => void;
  releaseWrites: () => void;
}

export function anIdea(overrides: Partial<SavingsIdea> = {}): SavingsIdea {
  return {
    id: "i1", category: "subscription", title: "Test idea 1", savings_low_cents: 12_000, savings_high_cents: 12_000, effort: "low",
    why_it_fits: "Test reason one.", steps: ["Test step one", "Test step two"], source_urls: ["https://www.example.com/offer"],
    card_details: null, expires_on: null, status: "open", last_confirmed_at: "2026-11-27T12:00:00", ...overrides,
  };
}

/** Research on, two ideas (a card and a subscription), two of three runs left. */
export function anOverview(overrides: Partial<SavingsOverview> = {}): SavingsOverview {
  const card = anIdea({
    id: "i2", category: "credit_card", title: "Test card offer", savings_low_cents: 75_000, savings_high_cents: 90_000, effort: "medium",
    expires_on: "2026-12-31", source_urls: ["https://www.testbank.example/card", "http://insecure.example/card"],
    card_details: { sign_up_bonus: "60,000 points", minimum_spend_dollars: 4000, spend_window_months: 3, annual_fee_dollars: 95, first_year_value_dollars: null, credit_impact: null },
  });
  return {
    research_enabled: true, total_savings_low_cents: 87_000, total_savings_high_cents: 102_000,
    last_researched_at: "2026-11-27T12:00:00", next_research_due_at: "2026-11-28T12:00:00", run_in_progress: false, latest_run: null,
    manual_runs_left: 2, manual_run_limit: 3, next_manual_run_at: null, ideas: [card, anIdea()], ...overrides,
  };
}

export function startSavingsServer(setup: Partial<SavingsOverview> = {}): SavingsServer {
  const waiting: Array<() => void> = [];
  const readWaiting: Array<() => void> = [];
  let isHoldingReads = false;
  let isHoldingWrites = false;
  const server: SavingsServer = {
    overview: anOverview(setup), failReadsWith: null, failWritesWith: null, failureDetail: "nope", role: "owner", reads: 0, writes: [],
    holdReads: () => {
      isHoldingReads = true;
    },
    releaseReads: () => {
      isHoldingReads = false;
      readWaiting.splice(0).forEach((answer) => answer());
    },
    holdWrites: () => {
      isHoldingWrites = true;
    },
    releaseWrites: () => {
      isHoldingWrites = false;
      waiting.splice(0).forEach((answer) => answer());
    },
  };
  api.defaults.adapter = ((config: InternalAxiosRequestConfig) => {
    const respond = (data: unknown, status = 200) => {
      const response = { data: JSON.parse(JSON.stringify(data)), status, statusText: "", headers: {}, config } as AxiosResponse;
      if (status < 400) return Promise.resolve(response);
      return Promise.reject(Object.assign(new Error(String(status)), { config, response, isAxiosError: true }));
    };
    const method = (config.method ?? "get").toLowerCase();
    const url = config.url ?? "";
    if (url === "/organizations") return respond(server.role === "unknown" ? [] : [{ id: "w1", name: "Mine", org_role: server.role, is_demo: false }]);
    if (method === "get" && url === "/savings") {
      server.reads += 1;
      const read = () => (server.failReadsWith ? respond(failedBody(server.failReadsWith), server.failReadsWith) : respond(server.overview));
      return isHoldingReads ? new Promise<AxiosResponse>((resolve, reject) => readWaiting.push(() => void read().then(resolve, reject))) : read();
    }
    const write = (): Promise<AxiosResponse> => {
      const body: unknown = config.data ? JSON.parse(String(config.data)) : null;
      if (server.failWritesWith === 0) return Promise.reject(Object.assign(new Error("Network Error"), { config, isAxiosError: true }));
      if (server.failWritesWith) return respond(failedBody(server.failWritesWith, server.failureDetail), server.failWritesWith);
      server.writes.push({ method, url, body });
      if (method === "put" && url === "/savings/settings") {
        server.overview = { ...server.overview, research_enabled: (body as { enabled: boolean }).enabled };
        return respond(server.overview);
      }
      if (method === "post" && url === "/savings/research") return respond({ run_id: "r1" }, 202);
      const ideaId = /^\/savings\/ideas\/(.+)$/.exec(url)?.[1];
      if (method === "patch" && ideaId) {
        const status = (body as { status: SavingsIdea["status"] }).status;
        server.overview = { ...server.overview, ideas: server.overview.ideas.filter((idea) => idea.id !== ideaId) };
        return respond({ ...anIdea({ id: ideaId }), status });
      }
      return respond({ detail: "not found" }, 404);
    };
    return isHoldingWrites ? new Promise<AxiosResponse>((resolve, reject) => waiting.push(() => void write().then(resolve, reject))) : write();
  }) as AxiosAdapter;
  return server;
}
