import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import RaidPrepTick from "@/games/wow-forever/components/raidPrep/RaidPrepTick";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { RAID_DUTIES } from "@mygamingassistant/api-client/wow/data/raidPrep/raidDuties";
import { RAID_PREP_PROOF } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepProofTags";
import { dutyTickId } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepIds";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { RaidPrepKey } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepKey";

export default function RaidDuties({ raid, classId, ticks }: { raid: RaidPrepKey; classId: WowClassId; ticks: Checklist }) {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-3">
      <p className="text-xs text-muted-foreground">
        {RAID_PREP_COPY.dutiesLead} <ProvenanceBadge {...RAID_PREP_PROOF.raidingAdvice} />
      </p>
      <ul>
        {RAID_DUTIES[classId].map((duty) => {
          const id = dutyTickId(raid, classId, duty.key);
          return (
            <li key={duty.key} data-testid="raid-prep-duty">
              <RaidPrepTick checked={ticks.checked.has(id)} onToggle={() => ticks.toggle(id)}>
                {duty.text}
                {duty.spells.length > 0 ? <span className="text-muted-foreground"> ({duty.spells.join(", ")})</span> : null}
              </RaidPrepTick>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
