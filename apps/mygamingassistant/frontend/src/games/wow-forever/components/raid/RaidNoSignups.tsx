import RaidDiscordLink from "@/games/wow-forever/components/raid/RaidDiscordLink";
import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";

interface RaidNoSignupsProps {
  discordUrl: string | null;
}

/** Nobody in the line-up yet: sign-ups happen on the raid's post, so point there. */
export default function RaidNoSignups({ discordUrl }: RaidNoSignupsProps) {
  return (
    <div className="space-y-3 rounded-xl border border-dashed bg-card p-6 text-center">
      <p className="text-sm text-muted-foreground">{RAID_PAGE_COPY.noSignups}</p>
      {discordUrl && <RaidDiscordLink url={discordUrl} />}
    </div>
  );
}
