import CharacterKeepControls from "@/games/wow-forever/components/character/CharacterKeepControls";
import CharacterGear from "@/games/wow-forever/components/character/CharacterGear";
import CharacterHeader from "@/games/wow-forever/components/character/CharacterHeader";
import CharacterDungeonsPanel from "@/games/wow-forever/components/character/CharacterDungeonsPanel";
import CharacterCollectionsPanel from "@/games/wow-forever/components/character/CharacterCollectionsPanel";
import CharacterProfessionsPanel from "@/games/wow-forever/components/character/CharacterProfessionsPanel";
import CharacterPvpPanel from "@/games/wow-forever/components/character/CharacterPvpPanel";
import CharacterReputationPanel from "@/games/wow-forever/components/character/CharacterReputationPanel";
import CharacterStatsPanel from "@/games/wow-forever/components/character/CharacterStatsPanel";
import CharacterTalentsPanel from "@/games/wow-forever/components/character/CharacterTalentsPanel";
import CharacterSheetSkeleton from "@/games/wow-forever/components/character/CharacterSheetSkeleton";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import { characterNameFromSlug } from "@mygamingassistant/api-client/wow/lib/character/characterSlug";
import { canRetryLookup, characterLookupProblem } from "@mygamingassistant/api-client/wow/lib/character/characterLookupProblem";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

interface CharacterSheetProps {
  slug: string | null;
  rawSlug: string | undefined;
  shown: CharacterResponse | undefined;
  error: unknown;
  isFetching: boolean;
}

/** What sits under the lookup: a prompt, the sheet, its skeleton, or why Blizzard couldn't give it. */
export default function CharacterSheet({ slug, rawSlug, shown, error, isFetching }: CharacterSheetProps) {
  if (!rawSlug) return <EmptyStateNote message={CHARACTER_COPY.lookupPrompt} />;
  if (slug === null) return <EmptyStateNote message={characterLookupProblem({ status: 400 })} />;
  if (shown) {
    return (
      <>
        <CharacterHeader character={shown} />
        <CharacterGear character={shown} />
        <CharacterStatsPanel character={shown} />
        {/* Keyed by character so another lookup starts with every profession closed. */}
        <CharacterProfessionsPanel key={shown.slug} character={shown} />
        {/* Keyed likewise, so another lookup opens its own first group. */}
        <CharacterReputationPanel key={`reputation-${shown.slug}`} character={shown} />
        <CharacterTalentsPanel character={shown} />
        {/* Keyed so another lookup starts open again. */}
        <CharacterDungeonsPanel key={`dungeons-${shown.slug}`} character={shown} />
        {/* Keyed so another lookup starts closed. */}
        <CharacterPvpPanel key={`pvp-${shown.slug}`} character={shown} />
        <CharacterCollectionsPanel key={`collections-${shown.slug}`} character={shown} />
      </>
    );
  }
  if (isFetching) return <CharacterSheetSkeleton />;
  if (error) {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded-xl border border-destructive/40 bg-card p-4 text-sm">
          {characterLookupProblem(error)}
        </p>
        {/* A name Blizzard no longer has can still be on the list, or in use. Not a failure that could pass. */}
        {canRetryLookup(error) ? null : <CharacterKeepControls slug={slug} name={characterNameFromSlug(slug)} />}
      </div>
    );
  }
  return <CharacterSheetSkeleton />;
}
