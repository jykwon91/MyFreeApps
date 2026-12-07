import { useToast } from "@platform/mobile";
import { useEffect } from "react";
import { registerToastSink } from "../../../lib/wowPlatform/phoneToastSink";

/** Hands the app's toast to the shared WoW code, which has no React tree of its own to ask. Mount it once, under the ToastProvider. */
export default function WowToastBridge() {
  const { showToast } = useToast();
  useEffect(() => registerToastSink(showToast), [showToast]);
  return null;
}
