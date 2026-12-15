import { GUILD_RESIST_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import { RESIST_FIGHTS } from "@mygamingassistant/api-client/wow/data/guild/resistFightsData";

/** What every resistance number assumes, which raids are open, and the schools with no fight. */
export default function GuildResistAbout() {
  return (
    <div className="space-y-1 text-xs text-muted-foreground" data-testid="guild-resist-about">
      <details data-testid="guild-resist-assumptions">
        <summary className="flex min-h-[44px] cursor-pointer items-center font-medium">{GUILD_RESIST_TEXT.assumptionsSummary}</summary>
        <ul className="list-disc space-y-1 pl-4">
          {RESIST_FIGHTS.assumptions.map((assumption) => (
            <li key={assumption} className="break-words">{assumption}</li>
          ))}
          <li className="break-words">{RESIST_FIGHTS.forever}</li>
        </ul>
      </details>
      <details data-testid="guild-resist-left-out">
        <summary className="flex min-h-[44px] cursor-pointer items-center font-medium">{GUILD_RESIST_TEXT.leftOutSummary}</summary>
        <ul className="list-disc space-y-1 pl-4">
          {RESIST_FIGHTS.leftOut.map(({ school, reason }) => (
            <li key={school} className="break-words">{reason}</li>
          ))}
        </ul>
      </details>
    </div>
  );
}
