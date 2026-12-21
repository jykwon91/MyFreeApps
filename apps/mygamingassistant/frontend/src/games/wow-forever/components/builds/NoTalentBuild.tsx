import { Link } from "react-router-dom";
import { OutboundLink } from "@platform/ui/discord-activity";
import { WARLOCK_DAMAGE_GUIDE } from "@mygamingassistant/api-client/wow/data/builds/warlockTalentBuilds";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { TALENTS_PATH } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";

/** No build of ours for this choice: say so, and point to the calculator (and a published guide when there is one). */
export default function NoTalentBuild({ classId, playstyle }: { classId: WowClassId; playstyle: PlaystyleId }) {
  const guide = classId === "warlock" && playstyle === "spec" ? WARLOCK_DAMAGE_GUIDE : null;
  return (
    <div data-testid="no-talent-build" className="rounded-xl border border-dashed bg-card p-4 space-y-2 text-sm">
      <p>{BUILDS_COPY.noTalentBuild}</p>
      {guide ? (
        <p>
          {BUILDS_COPY.guideLead}{" "}
          <OutboundLink href={guide.url} className="underline underline-offset-2">
            {guide.title}
          </OutboundLink>{" "}
          {BUILDS_COPY.guideChecked(guide.checked)}.
        </p>
      ) : null}
      <Link to={`${TALENTS_PATH}/${classId}`} className="inline-flex min-h-[44px] sm:min-h-[36px] items-center rounded-md border px-3 hover:bg-muted/40">
        {BUILDS_COPY.openCalculator}
      </Link>
    </div>
  );
}
