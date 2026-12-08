import GameIcon from "@/games/wow-forever/components/shared/GameIcon";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { fileIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconUrls";

interface LegacySummaryProps {
  cap: number;
  spent: number;
  earned: number;
  pointIcon: number;
  firstRewardRank: number | null;
}

/** The strip over the planner: this character's spending, the account's ticked points and the rank. */
export default function LegacySummary({ cap, spent, earned, pointIcon, firstRewardRank }: LegacySummaryProps) {
  const left = cap - spent;
  return (
    <section aria-label="Legacy summary" className="space-y-2" data-testid="legacy-summary">
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="rounded-xl border bg-card p-3">
          <p className="text-xs text-muted-foreground">{LEGACY_COPY.summary.character}</p>
          <p className="flex items-center gap-2 text-lg font-semibold">
            <GameIcon icon={fileIcon(pointIcon)} size={24} alt="" />
            <span data-testid="legacy-points-spent">
              {LEGACY_COPY.summary.spent(spent, cap)}
            </span>
          </p>
          <p className="text-sm" data-testid="legacy-points-left" aria-live="polite">
            {LEGACY_COPY.summary.left(left)}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-3">
          <p className="text-xs text-muted-foreground">{LEGACY_COPY.summary.earnedHeading}</p>
          <p className="text-lg font-semibold" data-testid="legacy-points-earned">
            {LEGACY_COPY.summary.earned(earned)}
          </p>
          <p className="text-sm text-muted-foreground">
            {earned > 0 ? LEGACY_COPY.summary.earnedSpend(Math.min(earned, cap)) : LEGACY_COPY.summary.earnedNone}
          </p>
        </div>
        <div className="rounded-xl border bg-card p-3">
          <p className="text-xs text-muted-foreground">{LEGACY_COPY.summary.rank}</p>
          <p className="text-lg font-semibold">
            {firstRewardRank !== null ? LEGACY_COPY.summary.firstReward(firstRewardRank) : LEGACY_COPY.summary.noRewards}
          </p>
          <p className="text-sm text-muted-foreground">{LEGACY_COPY.summary.howRankGoesUp}</p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {LEGACY_COPY.summary.accountWide(cap)}
      </p>
    </section>
  );
}
