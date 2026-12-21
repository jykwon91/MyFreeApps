import { AlertBox } from "@platform/ui";
import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";

/** Shown above every score — the numbers are estimates, and Forever's are unknown. */
export default function CompareDisclaimer() {
  return (
    <AlertBox variant="warning">
      <p className="font-medium">{COMPARE_COPY.disclaimerTitle}</p>
      <p className="mt-1">{COMPARE_COPY.disclaimerBody}</p>
    </AlertBox>
  );
}
