import { ORGANIZATION_HEADER } from "@platform/core/constants/organizationHeader";
import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosRequestConfig, InternalAxiosRequestConfig } from "axios";

type Role = "owner" | "admin" | "user" | "viewer";
export type OnboardingReply = { status: number } | "offline" | "never";

export interface OnboardingWorkspace {
  id: string;
  name: string;
  role: Role;
  completed: boolean;
}

export interface OnboardingServer {
  /** Every request but the workspace list. */
  requests: AxiosRequestConfig[];
  posts: AxiosRequestConfig[];
  setCompleteReply: (reply: OnboardingReply) => void;
}

export interface OnboardingServerOptions {
  role?: Role;
  completed?: boolean;
  /** More workspaces after w1 ("Mine"), each with its own profile. */
  others?: readonly OnboardingWorkspace[];
  /** How the profile read is answered: a status, no answer at all (offline), or never. */
  profileReply?: OnboardingReply;
  completeReply?: OnboardingReply;
  /** How the workspace list is answered; it lists every workspace by default. */
  organizationsReply?: OnboardingReply;
}

function answer(config: InternalAxiosRequestConfig, reply: OnboardingReply, data: unknown) {
  if (reply === "never") return new Promise<never>(() => undefined);
  if (reply === "offline") return Promise.reject(Object.assign(new Error("Network Error"), { config }));
  const response = { data, status: reply.status, statusText: "", headers: {}, config };
  if (reply.status < 400) return Promise.resolve(response);
  return Promise.reject(Object.assign(new Error(String(reply.status)), { config, response, isAxiosError: true }));
}

/**
 * A server for workspace w1, and any others, each with a tax profile that is, or isn't, onboarded.
 * The profile answered is the one for the workspace the request is sent for; finishing marks it onboarded.
 */
export function serveOnboarding({
  role = "owner",
  completed = false,
  others = [],
  profileReply = { status: 200 },
  completeReply = { status: 200 },
  organizationsReply = { status: 200 },
}: OnboardingServerOptions = {}): OnboardingServer {
  const requests: AxiosRequestConfig[] = [];
  const posts: AxiosRequestConfig[] = [];
  const workspaces: OnboardingWorkspace[] = [{ id: "w1", name: "Mine", role, completed }, ...others.map((workspace) => ({ ...workspace }))];
  let nextCompleteReply = completeReply;
  const workspaceFor = (config: InternalAxiosRequestConfig) => workspaces.find((workspace) => workspace.id === config.headers.get(ORGANIZATION_HEADER)) ?? workspaces[0];
  const profile = (workspace: OnboardingWorkspace) => ({
    id: `p-${workspace.id}`,
    organization_id: workspace.id,
    tax_situations: [],
    dependents_count: 0,
    onboarding_completed: workspace.completed,
  });
  const adapter: AxiosAdapter = (config) => {
    if (config.url === "/organizations") {
      return answer(config, organizationsReply, workspaces.map((workspace) => ({ id: workspace.id, name: workspace.name, org_role: workspace.role, is_demo: false })));
    }
    requests.push(config);
    const workspace = workspaceFor(config);
    if (config.url === "/tax-profile/complete-onboarding") {
      posts.push(config);
      const reply = nextCompleteReply;
      if (reply !== "offline" && reply !== "never" && reply.status < 400) workspace.completed = true;
      return answer(config, reply, profile(workspace));
    }
    if (config.url === "/tax-profile") return answer(config, profileReply, profile(workspace));
    return answer(config, { status: 200 }, []);
  };
  api.defaults.adapter = adapter;
  return { requests, posts, setCompleteReply: (reply) => (nextCompleteReply = reply) };
}
