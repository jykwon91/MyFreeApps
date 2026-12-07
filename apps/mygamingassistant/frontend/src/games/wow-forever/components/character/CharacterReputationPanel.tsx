import { useMemo, useState } from "react";
import CharacterReputationGroup from "@/games/wow-forever/components/character/CharacterReputationGroup";
import CharacterSectionNote from "@/games/wow-forever/components/character/CharacterSectionNote";
import { characterReputationsNote, groupReputations, initiallyOpenReputationGroups } from "@mygamingassistant/api-client/wow/lib/character/characterReputation";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

/**
 * The character's standing with each faction they've met, under the game's
 * reputation-pane headers. The first header starts open; others can open
 * beside it to compare.
 */
export default function CharacterReputationPanel({ character }: { character: CharacterResponse }) {
  const groups = useMemo(
    () => groupReputations(character.reputations ?? [], character.faction),
    [character.reputations, character.faction],
  );
  const [open, setOpen] = useState<ReadonlySet<number>>(() => initiallyOpenReputationGroups(groups));
  const note = characterReputationsNote(character.reputations);

  function toggle(groupId: number) {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(groupId)) next.add(groupId);
      return next;
    });
  }

  return (
    <section aria-labelledby="character-reputation-heading" className="space-y-3" data-testid="character-reputations">
      <h2 id="character-reputation-heading" className="text-lg font-semibold">
        {CHARACTER_COPY.sections.reputation}
      </h2>
      {note && (
        <CharacterSectionNote testId="character-reputations-note">{note}</CharacterSectionNote>
      )}
      {groups.map((group) => (
        <CharacterReputationGroup key={group.id} group={group} open={open.has(group.id)} onToggle={() => toggle(group.id)} />
      ))}
    </section>
  );
}
