import { Link } from "react-router-dom";
import { OutboundLink } from "@platform/ui/discord-activity";
import { WARLOCK_DAMAGE_GUIDE } from "@/games/wow-forever/data/builds/warlockTalentBuilds";
import type { WowClassId } from "@/games/wow-forever/data/classes";
import { TALENTS_PATH } from "@/games/wow-forever/data/talents/talentConfig";
import type { PlaystyleId } from "@/games/wow-forever/types/builds/playstyleId";

/** No build of ours for this choice: say so, and point to the calculator (and a published guide when there is one). */
export default function NoTalentBuild({ classId, playstyle }: { classId: WowClassId; playstyle: PlaystyleId }) {
  const guide = classId === "warlock" && playstyle === "spec" ? WARLOCK_DAMAGE_GUIDE : null;
  return (
    <div data-testid="no-talent-build" className="rounded-xl border border-dashed bg-card p-4 space-y-2 text-sm">
      <p>We don&apos;t have a talent build for this yet.</p>
      {guide ? (
        <p>
          For damage talents, see{" "}
          <OutboundLink href={guide.url} className="underline underline-offset-2">
            {guide.title}
          </OutboundLink>{" "}
          (checked {guide.checked}).
        </p>
      ) : null}
      <Link to={`${TALENTS_PATH}/${classId}`} className="inline-flex min-h-[44px] sm:min-h-[36px] items-center rounded-md border px-3 hover:bg-muted/40">
        Open the talent calculator
      </Link>
    </div>
  );
}
