import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import CharacterTalentSetBody from "@/games/wow-forever/components/character/CharacterTalentSetBody";
import CharacterTalentsSkeleton from "@/games/wow-forever/components/character/CharacterTalentsSkeleton";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { useTalentClass } from "@mygamingassistant/api-client/wow/hooks/useTalentClass";
import type { CharacterTalentGroup } from "@mygamingassistant/api-client/wow/types/character/characterTalentGroup";
import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";

interface CharacterTalentSetViewProps {
  classId: WowClassId;
  group: CharacterTalentGroup;
  level: number;
  /** "Active talents" / "Other saved talents" when the character has more than one; null otherwise. */
  label: string | null;
}

/** One saved set, once the class's trees (their own chunk) have loaded. */
export default function CharacterTalentSetView({ classId, group, level, label }: CharacterTalentSetViewProps) {
  const state = useTalentClass(classId);
  if (state.status === "loading") return <CharacterTalentsSkeleton />;
  if (state.status === "error") {
    return <LoadErrorRetry message={CHARACTER_COPY.talentTreesFailed} onRetry={state.retry} retrying={state.retrying} />;
  }
  return <CharacterTalentSetBody classId={classId} trees={state.data.trees} group={group} level={level} label={label} />;
}
