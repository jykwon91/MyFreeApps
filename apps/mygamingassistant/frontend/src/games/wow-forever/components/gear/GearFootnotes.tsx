import DataFreshnessNote from "@/games/wow-forever/components/whatsNew/DataFreshnessNote";
import { GEAR_COPY } from "@mygamingassistant/api-client/wow/data/gear/gearCopy";
import { gearLevelingNote } from "@mygamingassistant/api-client/wow/lib/gear/gearItemText";

interface GearFootnotesProps {
  leveling: boolean;
  /** Leveling: items left out because nothing says what level you get them at. */
  unknownLevelCount: number;
  clientBuild: string;
  /** False when the scores aren't the leveling weights (a playstyle's own). */
  levelingWeights?: boolean;
}

/** Where the data comes from and the close-score rule. */
export default function GearFootnotes({ leveling, unknownLevelCount, clientBuild, levelingWeights = true }: GearFootnotesProps) {
  return (
    <div className="rounded-xl border bg-card p-4 space-y-3 text-xs text-muted-foreground">
      <p>{GEAR_COPY.sourceKeyLead(clientBuild)}</p>
      <DataFreshnessNote />
      <p>{GEAR_COPY.closeRule}</p>
      {leveling ? <p>{gearLevelingNote(levelingWeights, unknownLevelCount)}</p> : null}
    </div>
  );
}
