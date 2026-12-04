import { serverSummary } from "@mygamingassistant/api-client/wow/lib/serverStatus/serverSummary";
import type { ServerSummary } from "@mygamingassistant/api-client/wow/types/serverStatus/serverSummary";

const TONE_CLASS: Readonly<Record<ServerSummary["tone"], string>> = {
  success: "text-green-600 dark:text-green-400",
  warning: "text-amber-600 dark:text-amber-400",
  danger: "text-red-600 dark:text-red-400",
};

/** Coloured summary text for the server-status section. */
export default function SummaryLine({ offlineCount, total }: { offlineCount: number; total: number }) {
  const { tone, text } = serverSummary(offlineCount, total);
  return <span className={TONE_CLASS[tone]}>{text}</span>;
}
