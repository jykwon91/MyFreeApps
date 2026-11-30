import api from "@platform/core/lib/api";
import type { AxiosAdapter, AxiosRequestConfig, InternalAxiosRequestConfig } from "axios";

type Role = "owner" | "admin" | "user" | "viewer";
export type OnboardingReply = { status: number } | "offline" | "never";

export interface OnboardingServer {
  /** Every request but the workspace list. */
  requests: AxiosRequestConfig[];
  posts: AxiosRequestConfig[];
  setCompleteReply: (reply: OnboardingReply) => void;
}

export interface OnboardingServerOptions {
  role?: Role;
  completed?: boolean;
  /** How the profile read is answered: a status, no answer at all (offline), or never. */
  profileReply?: OnboardingReply;
  completeReply?: OnboardingReply;
}

function answer(config: InternalAxiosRequestConfig, reply: OnboardingReply, data: unknown) {
  if (reply === "never") return new Promise<never>(() => undefined);
  if (reply === "offline") return Promise.reject(Object.assign(new Error("Network Error"), { config }));
  const response = { data, status: reply.status, statusText: "", headers: {}, config };
  if (reply.status < 400) return Promise.resolve(response);
  return Promise.reject(Object.assign(new Error(String(reply.status)), { config, response, isAxiosError: true }));
}

/** A server for workspace w1 with a tax profile that is, or isn't, onboarded; finishing marks it onboarded. */
export function serveOnboarding({ role = "owner", completed = false, profileReply = { status: 200 }, completeReply = { status: 200 } }: OnboardingServerOptions = {}): OnboardingServer {
  const requests: AxiosRequestConfig[] = [];
  const posts: AxiosRequestConfig[] = [];
  let isCompleted = completed;
  let nextCompleteReply = completeReply;
  const profile = () => ({ id: "p1", organization_id: "w1", tax_situations: [], dependents_count: 0, onboarding_completed: isCompleted });
  const adapter: AxiosAdapter = (config) => {
    if (config.url === "/organizations") return answer(config, { status: 200 }, [{ id: "w1", name: "Mine", org_role: role, is_demo: false }]);
    requests.push(config);
    if (config.url === "/tax-profile/complete-onboarding") {
      posts.push(config);
      const reply = nextCompleteReply;
      if (reply !== "offline" && reply !== "never" && reply.status < 400) isCompleted = true;
      return answer(config, reply, profile());
    }
    if (config.url === "/tax-profile") return answer(config, profileReply, profile());
    return answer(config, { status: 200 }, []);
  };
  api.defaults.adapter = adapter;
  return { requests, posts, setCompleteReply: (reply) => (nextCompleteReply = reply) };
}
