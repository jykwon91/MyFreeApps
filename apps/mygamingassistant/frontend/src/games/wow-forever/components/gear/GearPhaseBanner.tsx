import { AlertBox } from "@platform/ui";
import { OutboundLink } from "@platform/ui/discord-activity";
import { Link } from "react-router-dom";
import { PRE_BIS_PATH } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { PUBLISHED_LIST } from "@mygamingassistant/api-client/wow/data/gear/gearPageConfig";

/** What phase this is for, what the scores rest on, and why the order is only approximate. */
export default function GearPhaseBanner() {
  return (
    <AlertBox variant="info">
      <div className="space-y-2" data-testid="gear-phase-banner">
        <p>
          <strong>{GEAR_COPY.phaseTitle}</strong> {GEAR_COPY.phaseBody}
        </p>
        <p>
          <Link to={PRE_BIS_PATH} className="inline-flex min-h-11 items-center font-medium underline underline-offset-2">
            {GEAR_COPY.preBisLink}
          </Link>
        </p>
        <p>
          {GEAR_COPY.comparePrefix}{" "}
          <OutboundLink href={PUBLISHED_LIST.url} className="underline underline-offset-2">
            {GEAR_COPY.publishedLink(PUBLISHED_LIST.name)}
          </OutboundLink>{" "}
          {GEAR_COPY.publishedChecked(PUBLISHED_LIST.checked)}
        </p>
      </div>
    </AlertBox>
  );
}
