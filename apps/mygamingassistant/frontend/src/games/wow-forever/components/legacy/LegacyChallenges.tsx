import LegacyCategorySection from "@/games/wow-forever/components/legacy/LegacyCategorySection";
import { LEGACY_COPY } from "@mygamingassistant/api-client/wow/data/legacy/legacyCopy";
import { challengeCountText } from "@mygamingassistant/api-client/wow/lib/legacy/legacyChallengeCounts";
import type { LegacyCategory } from "@mygamingassistant/api-client/wow/types/legacy/legacyCategory";

interface LegacyChallengesProps {
  categories: readonly LegacyCategory[];
  checked: ReadonlySet<string>;
  /** How many of the listed challenges are ticked. */
  doneCount: number;
  total: number;
  onToggle: (id: string) => void;
  onClear: () => void;
}

/** Every challenge that earns Legacy points, by category, with a tick list kept in this browser. */
export default function LegacyChallenges({ categories, checked, doneCount, total, onToggle, onClear }: LegacyChallengesProps) {
  return (
    <section aria-labelledby="legacy-challenges-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="legacy-challenges-heading" className="text-lg font-semibold">
          {LEGACY_COPY.challenges.heading}
        </h2>
        <button
          type="button"
          onClick={onClear}
          disabled={doneCount === 0}
          className="min-h-[44px] rounded-md border px-3 text-sm hover:bg-muted/40 disabled:opacity-40"
        >
          {LEGACY_COPY.challenges.clear}
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        {LEGACY_COPY.challenges.introBefore}
        <span data-testid="legacy-ticked-count">{challengeCountText(doneCount, total)}</span>
        {LEGACY_COPY.challenges.introAfter}
      </p>
      <div className="space-y-2">
        {categories.map((category) => (
          <LegacyCategorySection key={category.name} category={category} checked={checked} onToggle={onToggle} />
        ))}
      </div>
    </section>
  );
}
