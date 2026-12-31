import { DEFAULT_REQUEST_TIMEOUT_MS } from "@platform/core/constants/requestTimeouts";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { assertSecureApiUrl, clearDataExportFiles, installErrorReporting, reportClientError, onAccountLeft, refetchOnForeground, resetCacheOnAccountChange } from "@platform/mobile";
import { configureStore } from "@reduxjs/toolkit";
import { API_BASE_URL } from "../constants/api";
import { clearSharedInboxQuietly } from "../features/outbox/importSharedInbox";
import { openSharedInbox } from "../features/outbox/sharedInbox";
import { errorName } from "../utils/errorName";
import { session } from "./session";

assertSecureApiUrl(API_BASE_URL);

// First, so a failure anywhere after it reaches the app's own server, signed in or not.
installErrorReporting({ baseUrl: API_BASE_URL, session });

// Requests throw until the platform is configured, and nothing sends one without the store.
configurePlatform({
  baseURL: API_BASE_URL,
  requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
  tokenStore: session.tokenStore,
  orgStore: { get: () => null },
  isOnLogin: () => false,
  refreshSession: session.refreshSession,
  currentAccount: session.currentAccount,
});

export function makeStore() {
  return configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
}

export const store = makeStore();

resetCacheOnAccountChange(session, () => store.dispatch(baseApi.util.resetApiState()));

// Back from the background (or back online), what's on screen loads again.
refetchOnForeground(store.dispatch);

// A data export on the way to the share sheet is the whole account: it goes when the account leaves the phone.
// (The outbox is keyed per account, so notes need nothing here.)
onAccountLeft(session, clearDataExportFiles);

// Notes shared from other apps wait in the App Group container, outside the outbox's per-account rows: they and the
// id they were written under go when the account leaves. The sign-out and delete screens clear it too; this is the
// backstop for a delete screen whose own clear failed (it ignores that).
onAccountLeft(session, () =>
  clearSharedInboxQuietly(openSharedInbox(), (code, error) =>
    reportClientError({ description: "Couldn't clear the notes shared to this phone", code: `${code}:${errorName(error)}` }),
  ),
);

export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore["dispatch"];
export type RootState = ReturnType<typeof store.getState>;
