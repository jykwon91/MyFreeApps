import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";
import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosRequestConfig, AxiosResponse } from "axios";

export interface SpendingCategoriesServer {
  role: string;
  categories: SpendingCategory[];
  requests: AxiosRequestConfig[];
  /** Every read fails with this status. */
  failReadsWith: number | null;
  /** The next write is refused with this status and body. */
  refuseNextWriteWith: { status: number; body: unknown } | null;
}

export function aCategory(overrides: Partial<SpendingCategory> = {}): SpendingCategory {
  return {
    id: "c1",
    organization_id: "o1",
    name: "Groceries",
    is_default: false,
    archived_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

/** Answers the workspace list and the spending-categories routes like the server does, and remembers what it was asked. */
export function startSpendingCategoriesServer(initial: { categories?: SpendingCategory[]; role?: string } = {}): SpendingCategoriesServer {
  const server: SpendingCategoriesServer = {
    role: initial.role ?? "owner",
    categories: JSON.parse(JSON.stringify(initial.categories ?? [])) as SpendingCategory[],
    requests: [],
    failReadsWith: null,
    refuseNextWriteWith: null,
  };

  api.defaults.adapter = ((config) => {
    const respond = (data: unknown, status = 200) => {
      const response = { data: JSON.parse(JSON.stringify(data)), status, statusText: "", headers: {}, config } as AxiosResponse;
      if (status < 400) return Promise.resolve(response);
      return Promise.reject(Object.assign(new Error(String(status)), { config, response, isAxiosError: true }));
    };
    if (config.url === "/organizations") return respond([{ id: "w1", name: "Mine", org_role: server.role, is_demo: false }]);
    server.requests.push(config);
    const method = (config.method ?? "get").toLowerCase();
    if (method === "get") {
      if (server.failReadsWith) return respond({ detail: "nope" }, server.failReadsWith);
      const params = (config.params ?? {}) as { include_archived?: boolean };
      return respond({ items: server.categories.filter((row) => params.include_archived || row.archived_at === null) });
    }
    if (server.refuseNextWriteWith) {
      const { status, body } = server.refuseNextWriteWith;
      server.refuseNextWriteWith = null;
      return respond(body, status);
    }
    const sent = config.data ? (JSON.parse(String(config.data)) as { name?: string }) : {};
    const [, , id, action] = (config.url ?? "").split("/");
    if (method === "post" && !id) {
      const made = aCategory({ id: `made${server.categories.length + 1}`, name: sent.name ?? "" });
      server.categories.push(made);
      return respond(made, 201);
    }
    const row = server.categories.find((candidate) => candidate.id === id);
    if (!row) return respond({ detail: "Category not found" }, 404);
    if (method === "patch") row.name = sent.name ?? row.name;
    if (action === "archive") row.archived_at = "2026-02-01T00:00:00Z";
    if (action === "unarchive") row.archived_at = null;
    return respond(row);
  }) as AxiosAdapter;
  return server;
}

/** The writes sent so far, in order, with their bodies read. */
export function categoryWrites(server: SpendingCategoriesServer): { method: string; url: string; body: Record<string, unknown> }[] {
  return server.requests
    .filter((request) => request.method?.toLowerCase() !== "get")
    .map((request) => ({
      method: (request.method ?? "").toLowerCase(),
      url: request.url ?? "",
      body: request.data ? (JSON.parse(String(request.data)) as Record<string, unknown>) : {},
    }));
}
