import DataFreshnessNote from "@/games/wow-forever/components/whatsNew/DataFreshnessNote";
import { CLOSE_SCORE_PCT } from "@mygamingassistant/api-client/wow/data/gear/gearPageConfig";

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
      <p>
        &ldquo;Game files&rdquo; = the Forever client ({clientBuild}). &ldquo;Classic data&rdquo; = where the item came from in
        Classic (cmangos, GPL). &ldquo;No Forever source&rdquo; = the same, where the client has no table for it: it has
        no boss loot table, so boss drops carry it, and most dungeon drops show as &ldquo;Source unknown&rdquo;. Blizzard&apos;s
        API hasn&apos;t been checked for either.
      </p>
      <DataFreshnessNote />
      <p>
        An item with a known source ranks above one with none unless the unknown one scores more than {CLOSE_SCORE_PCT}%
        higher — the weights can&apos;t tell items that close apart.
      </p>
      {leveling ? (
        <p>
          {levelingWeights ? "While leveling, every spec of a class uses one rule-of-thumb weighting. " : ""}
          {unknownLevelCount > 0 ? `${unknownLevelCount} items are left out because nothing says what level you can get them at.` : ""}
        </p>
      ) : null}
    </div>
  );
}
