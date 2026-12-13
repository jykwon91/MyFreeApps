import { AlertBox } from "@platform/ui";
import { OutboundLink } from "@platform/ui/discord-activity";
import { Link } from "react-router-dom";
import { PRE_BIS_PATH } from "@mygamingassistant/api-client/wow/data/preBis/preBisConfig";
import { PUBLISHED_LIST, RAIDS_OPEN_LABEL } from "@mygamingassistant/api-client/wow/data/gear/gearPageConfig";

/** What phase this is for, what the scores rest on, and why the order is only approximate. */
export default function GearPhaseBanner() {
  return (
    <AlertBox variant="info">
      <div className="space-y-2" data-testid="gear-phase-banner">
        <p>
          <strong>Pre-raid phase.</strong> Raids opened on {RAIDS_OPEN_LABEL}; this list leaves raid loot out. Scores use
          Classic&apos;s Pawn stat weights: Forever hasn&apos;t published its stat values or hit cap, so the ranking is
          approximate. Drop rates and set bonuses aren&apos;t shown.
        </p>
        <p>
          <Link to={PRE_BIS_PATH} className="inline-flex min-h-11 items-center font-medium underline underline-offset-2">
            Pre-raid BiS plan: how to get each item, dungeon runs and route
          </Link>
        </p>
        <p>
          Compare with a published list:{" "}
          <OutboundLink href={PUBLISHED_LIST.url} className="underline underline-offset-2">
            {PUBLISHED_LIST.name}&apos;s WoW Forever BiS lists
          </OutboundLink>{" "}
          (checked {PUBLISHED_LIST.checked}).
        </p>
      </div>
    </AlertBox>
  );
}
