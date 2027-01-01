import type { SavingsOverview } from "@mybookkeeper/api-client/types/savings/savings-overview";
import { savingsRunNotice } from "@mybookkeeper/api-client/utils/savingsView";
import { Banner } from "@platform/mobile";

interface SavingsRunBannerProps {
  overview: Pick<SavingsOverview, "run_in_progress" | "latest_run">;
}

/** News about the research run: it is going, or the last one didn't finish. Nothing otherwise. */
export default function SavingsRunBanner({ overview }: SavingsRunBannerProps) {
  const notice = savingsRunNotice(overview);
  if (notice === null) return null;
  return <Banner message={notice.message} tone={notice.kind === "running" ? "info" : "warning"} />;
}
