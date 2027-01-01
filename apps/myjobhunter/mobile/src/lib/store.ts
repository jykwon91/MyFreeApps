import jobAnalysisReducer from "@myjobhunter/api-client/store/jobAnalysisSlice";
import { clearPersonRegistries } from "@myjobhunter/api-client/utils/clearPersonRegistries";
import { DEFAULT_REQUEST_TIMEOUT_MS } from "@platform/core/constants/requestTimeouts";
import { configurePlatform } from "@platform/core/platform/configurePlatform";
import { baseApi } from "@platform/core/store/baseApi";
import { assertSecureApiUrl, installErrorReporting, clearDataExportFiles, clearPickerCopies, onAccountLeft, refetchOnForeground, resetCacheOnAccountChange } from "@platform/mobile";
import { configureStore } from "@reduxjs/toolkit";
import { API_BASE_URL } from "../constants/api";
import { forgetAccountPreferences } from "./forgetAccountPreferences";
import { clearResumeExportFiles } from "./resumeExportFiles";
import { writeResumeSessionId } from "./resumeSessionStore";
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
    // The last analysis is kept, as on the website, so leaving the Analyze screen and coming back
    // doesn't pay for a second one. Resetting the API cache empties it too.
    reducer: { [baseApi.reducerPath]: baseApi.reducer, jobAnalysis: jobAnalysisReducer },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
}

export const store = makeStore();
// Queries that ask for it, such as the board's stage ages, refetch when the app comes back to the foreground.
refetchOnForeground(store.dispatch);

// What one account leaves on the phone that the next shouldn't open: a copy of its data export or
// its resume on the way to the share sheet, the resume session it was working on (the next
// account would only find it gone), and its dismissed reminders and folded board lanes. None of these throw, so the cache reset below always runs.
onAccountLeft(session, () => {
  clearDataExportFiles();
  void writeResumeSessionId(null);
  clearResumeExportFiles();
  clearPickerCopies();
  void forgetAccountPreferences();
});
// The analysis slice resets with the API cache, so the next account never sees the last one's; so do what is remembered of each person's requests.
resetCacheOnAccountChange(session, () => {
  store.dispatch(baseApi.util.resetApiState());
  clearPersonRegistries();
});

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = AppStore["dispatch"];
