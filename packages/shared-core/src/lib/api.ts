import axios from "axios";
import type { AxiosResponse } from "axios";
import { installStepUpInterceptor } from "../auth/stepUpInterceptor";
import { getPlatform, onPlatformConfigured } from "../platform/configurePlatform";
import { ORGANIZATION_HEADER } from "../constants/organizationHeader";
import { NO_REFRESH_URL_PARTS } from "../constants/sessionRefresh";
import { adoptReissuedToken } from "./adoptReissuedToken";
import { notifyAuthChange } from "./auth-store";
import { renewAfterUnauthorized } from "./renewAfterUnauthorized";
import { renewBeforeSending } from "./renewBeforeSending";
import { isExemptFromSignOut } from "./signOutExemptions";
import type { SessionRetryConfig } from "./types/SessionRetryConfig";
import { sessionRenewalUnreachableError } from "../utils/sessionRenewalUnreachableError";
import { throwIfSignInChanged } from "../utils/throwIfSignInChanged";

const api = axios.create();

// A 401 the sign-in couldn't be renewed for, with no answer from the server, isn't a refusal: it
// reads as no response, so screens say they're offline. One whose sign-in is over keeps its 401.
async function retryWithNewSession(config: SessionRetryConfig, err: unknown): Promise<AxiosResponse> {
  const renewal = await renewAfterUnauthorized({ token: config._sentToken ?? null, account: config._sentAccount });
  if (renewal === "unreachable") return Promise.reject(sessionRenewalUnreachableError(config));
  if (renewal === "ended") return Promise.reject(err);
  config._sessionRetried = true;
  return api.request(config);
}

// A request may name a longer timeout of its own: uploads and model calls do.
onPlatformConfigured(({ baseURL, requestTimeoutMs }) => {
  api.defaults.baseURL = baseURL;
  api.defaults.timeout = requestTimeoutMs ?? 0;
});

// The stores must not throw: a read that throws would fail every request
// instead of sending it unauthenticated.
// A request that names its own Authorization keeps it. One this client attached is
// replaced when the request is sent again, since the token may have changed.
// `startedBy` is who a request held back for a renewal was started by.
function attachSignIn(config: SessionRetryConfig, startedBy: string | null = null): SessionRetryConfig {
  const { tokenStore, currentAccount } = getPlatform();

  // Checked in the same step that reads the token, so the sign-in can't change between the two.
  const account = currentAccount?.();
  throwIfSignInChanged(config._sessionRetried ? config._sentAccount : startedBy, account);
  if (!config._sessionRetried) config._sentAccount = account;

  if (!config.headers.Authorization || config._sentToken !== undefined) {
    const token = tokenStore.get();
    config._sentToken = token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      config.headers.delete("Authorization");
    }
  }

  return config;
}

/** Whether to ask the platform if the sign-in has to be renewed before this request goes out. */
function mayNeedRenewal(config: SessionRetryConfig): boolean {
  const { tokenStore, refreshSession } = getPlatform();
  if (!tokenStore.renewalNeed || !refreshSession || config._sessionRetried) return false;
  // One that brings its own Authorization doesn't use the sign-in, and these are how one is got and given up.
  if (config.headers.Authorization && config._sentToken === undefined) return false;
  const url = config.url ?? "";
  return !NO_REFRESH_URL_PARTS.some((part) => url.includes(part));
}

api.interceptors.request.use((config: SessionRetryConfig) => {
  // Set once, before any wait: a request goes to the workspace it was started in, even if the user
  // has switched while the sign-in was renewed, for it or for a retry of it.
  if (!config.headers.has(ORGANIZATION_HEADER)) {
    const orgId = getPlatform().orgStore.get();
    if (orgId) config.headers.set(ORGANIZATION_HEADER, orgId);
  }
  if (!mayNeedRenewal(config)) return attachSignIn(config);
  return renewBeforeSending(config).then((startedBy) => attachSignIn(config, startedBy));
});

function _hasStepUpHeader(headers: unknown): boolean {
  if (!headers || typeof headers !== "object") return false;
  const value =
    (headers as Record<string, unknown>)["x-require-step-up"] ??
    (headers as Record<string, unknown>)["X-Require-Step-Up"];
  return value === "totp" || value === "reauth";
}

api.interceptors.response.use(
  (res) => {
    adoptReissuedToken(res);
    return res;
  },
  async (err) => {
    if (err.response?.status === 401 && !isExemptFromSignOut(err.config?.url)) {
      // Step-up 401s (X-Require-Step-Up: totp | reauth) are owned by
      // the step-up interceptor — do NOT clear the token here. Without
      // this exclusion the existing logout-on-401 path would clobber
      // the JWT before the step-up retry could fire.
      if (_hasStepUpHeader(err.response?.headers)) {
        return Promise.reject(err);
      }
      const { isOnLogin, tokenStore, refreshSession } = getPlatform();
      const config: SessionRetryConfig | undefined = err.config;
      if (refreshSession) {
        const url: string = err.config?.url ?? "";
        if (
          !config ||
          config._sessionRetried ||
          config._sentToken === undefined ||
          NO_REFRESH_URL_PARTS.some((part) => url.includes(part))
        ) {
          return Promise.reject(err);
        }
        return retryWithNewSession(config, err);
      }
      const isLoginRequest = err.config?.url?.includes("/auth/");
      // Only a rejection of the token signed in now signs out. One sent with a token
      // since replaced, by a sign-in here or in another tab, says nothing about it.
      const rejectedCurrentToken = config?._sentToken === tokenStore.get();
      if (!isLoginRequest && !isOnLogin() && rejectedCurrentToken) {
        tokenStore.clear();
        notifyAuthChange();
      }
    }
    if (err.response?.status === 403) {
      err.message = err.response?.data?.detail ?? "You don't have permission to do that.";
    }
    return Promise.reject(err);
  }
);

installStepUpInterceptor(api);

export default api;
