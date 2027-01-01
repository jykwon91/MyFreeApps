import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import { useCanWrite } from "@/shared/hooks/useOrgRole";
import SavingsResearchToggle from "./SavingsResearchToggle";

/** Research is off: what turning it on sends, and to whom, before the switch. */
export default function SavingsOffState() {
  const canWrite = useCanWrite();
  if (!canWrite) {
    return (
      <section className="border rounded-lg p-6 space-y-4 max-w-2xl" data-testid="savings-off">
        <h2 className="text-lg font-semibold">{MSG.offTitleViewer}</h2>
        <p className="text-sm text-muted-foreground">{MSG.offBodyViewer}</p>
      </section>
    );
  }
  return (
    <section className="border rounded-lg p-6 space-y-4 max-w-2xl" data-testid="savings-off">
      <h2 className="text-lg font-semibold">{MSG.offTitle}</h2>
      <p className="text-sm text-muted-foreground">{MSG.offBody}</p>
      <SavingsResearchToggle turnOn />
    </section>
  );
}
