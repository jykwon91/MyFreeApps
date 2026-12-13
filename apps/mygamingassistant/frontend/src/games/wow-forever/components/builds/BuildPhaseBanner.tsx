import { AlertBox } from "@platform/ui";
import { RAIDS_OPEN_LABEL } from "@mygamingassistant/api-client/wow/data/gear/gearPageConfig";

/** What the rankings rest on, and why they're only approximate. */
export default function BuildPhaseBanner() {
  return (
    <AlertBox variant="info">
      <p data-testid="build-phase-banner">
        <strong>Approximate rankings.</strong> Forever hasn&apos;t published its stat values, so scores use Classic formulas and
        rules of thumb. Raid loot isn&apos;t listed (raids opened on {RAIDS_OPEN_LABEL}), and set bonuses and most procs aren&apos;t
        counted.
      </p>
    </AlertBox>
  );
}
