import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import { RAID_PREP_SOURCES, RAID_RESET_NOTE } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepRaids";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";

/** Where the page's facts come from, how old they are, and what's in the game files but not open. */
export default function RaidPrepSources({ data }: { data: RaidPrepData }) {
  return (
    <footer data-testid="raid-prep-sources" className="space-y-2 border-t pt-4 text-xs text-muted-foreground">
      <p>{RAID_RESET_NOTE}</p>
      <p>
        {RAID_PREP_COPY.checked(data.generatedAt, data.apiBuild, data.clientBuild)}
      </p>
      <p>{RAID_PREP_COPY.otherRaids(data.otherRaidMaps)}</p>
      <ul>
        {RAID_PREP_SOURCES.map((source) => (
          <li key={source.url}>
            <a href={source.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-2">
              {source.label}
            </a>
          </li>
        ))}
      </ul>
    </footer>
  );
}
