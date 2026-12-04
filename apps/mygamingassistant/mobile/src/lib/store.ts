import { DEFAULT_REQUEST_TIMEOUT_MS } from "@platform/core/constants/requestTimeouts";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { configureWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { assertSecureApiUrl, installErrorReporting, refetchOnForeground } from "@platform/mobile";
import { configureStore } from "@reduxjs/toolkit";
import { API_BASE_URL } from "../constants/api";
import { noTokenStore } from "./noTokenStore";
import { phoneWowPlatform } from "./wowPlatform/phoneWowPlatform";

assertSecureApiUrl(API_BASE_URL);

// First, so a failure anywhere after it reaches the app's own server.
installErrorReporting({ baseUrl: API_BASE_URL });

// Requests throw until the platform is configured, and nothing sends one without the store.
// The platform insists on these three, though nobody signs in: no token, no organisation, never on a login page.
configurePlatform({
  baseURL: API_BASE_URL,
  requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
  tokenStore: noTokenStore,
  orgStore: { get: () => null },
  isOnLogin: () => false,
});

// Before anything renders: the shared WoW code throws without it.
configureWowPlatform(phoneWowPlatform);

export function makeStore() {
  return configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
}

export const store = makeStore();
// React Native can't tell the API layer when the app or the network comes back; polling pauses until it does.
refetchOnForeground(store.dispatch);

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore["dispatch"];
export type RootState = ReturnType<typeof store.getState>;
