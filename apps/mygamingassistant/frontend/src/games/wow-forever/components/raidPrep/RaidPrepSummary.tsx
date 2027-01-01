import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { nextStage } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepProgress";
import type { RaidPrepStage } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepStage";

/** Where you are: the next thing to do, and a jump to every stage. */
export default function RaidPrepSummary({ raidName, stages }: { raidName: string; stages: readonly RaidPrepStage[] }) {
  const next = nextStage(stages);
  return (
    <div className="space-y-1 rounded-xl border bg-card p-4" data-testid="raid-prep-summary">
      <p className="font-semibold">
        {RAID_PREP_COPY.summaryLine(raidName, next)}
      </p>
      <nav aria-label="On this page" className="flex flex-wrap gap-x-4 text-sm">
        {stages.map((stage, index) => (
          <a key={stage.id} href={`#${stage.id}`} className="inline-flex min-h-11 items-center underline underline-offset-2">
            {index + 1}. {stage.title}
          </a>
        ))}
      </nav>
    </div>
  );
}
