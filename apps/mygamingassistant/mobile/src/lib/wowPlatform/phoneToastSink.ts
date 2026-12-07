import type { WowToasts } from "@mygamingassistant/api-client/wow/types/platform/wowToasts";
import type { ToastContextValue } from "@platform/mobile";

type ShowToast = ToastContextValue["showToast"];

let sink: ShowToast | null = null;

/** Where the shared WoW code's messages go: the app's toast, handed over by the bridge under its provider. Returns the way to take it back. */
export function registerToastSink(showToast: ShowToast): () => void {
  sink = showToast;
  return () => {
    if (sink === showToast) sink = null;
  };
}

function send(message: string, variant: "success" | "error"): void {
  if (!sink) throw new Error("The phone's WoW toasts have no bridge: mount WowToastBridge under the ToastProvider.");
  sink(message, variant);
}

/** The shared code's `toast`. With no bridge mounted it throws, so a message can't be lost quietly. */
export const phoneToasts: WowToasts = {
  success: (message) => send(message, "success"),
  error: (message) => send(message, "error"),
};
