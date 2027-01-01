import { AlertBox } from "@platform/ui";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";

/** What the rankings rest on, and why they're only approximate. */
export default function BuildPhaseBanner() {
  return (
    <AlertBox variant="info">
      <p data-testid="build-phase-banner">
        <strong>{BUILDS_COPY.approximateTitle}</strong> {BUILDS_COPY.approximateBody}
      </p>
    </AlertBox>
  );
}
