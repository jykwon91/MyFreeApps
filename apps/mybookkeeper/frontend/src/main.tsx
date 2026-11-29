import React from "react";
import ReactDOM from "react-dom/client";
import posthog from "posthog-js";
import { setupListeners } from "@reduxjs/toolkit/query";
import { installStaleChunkRecovery } from "@platform/ui";
import { installFrontendErrorReporting } from "@/shared/lib/report-frontend-error";
import { store } from "@/shared/store";
import App from "./App";
import "./index.css";

installFrontendErrorReporting();

if (import.meta.env.PROD) {
  const posthogKey = import.meta.env.VITE_POSTHOG_KEY;
  if (posthogKey) {
    posthog.init(posthogKey, {
      api_host: import.meta.env.VITE_POSTHOG_HOST ?? "https://us.i.posthog.com",
      person_profiles: "identified_only",
      capture_pageview: true,
      capture_pageleave: true,
      autocapture: true,
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: "[data-ph-mask]",
      },
    });
  }
}

// A tab opened before a deploy can't load the new build's lazy chunks —
// reload once onto the new build (guarded so it can never loop).
installStaleChunkRecovery();

// Activates baseApi's refetchOnFocus / refetchOnReconnect. Without this call
// both options are inert and the app serves stale cache after a tab regains focus.
setupListeners(store.dispatch);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);