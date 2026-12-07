import {
  characterReputationsNote,
  groupReputations,
  initiallyOpenReputationGroups,
} from "@mygamingassistant/api-client/wow/lib/character/characterReputation";
import type { CharacterReputation } from "@mygamingassistant/api-client/wow/types/character/characterReputation";
import { useTheme } from "@platform/mobile";
import { useMemo, useState } from "react";
import { View } from "react-native";
import CharacterReputationGroup from "./CharacterReputationGroup";
import CharacterSectionNote from "./CharacterSectionNote";

interface CharacterReputationBodyProps {
  reputations: readonly CharacterReputation[] | null;
  faction: string;
}

/** The headers, the first one open; the others can open beside it to compare. */
export default function CharacterReputationBody({ reputations, faction }: CharacterReputationBodyProps) {
  const { spacing } = useTheme();
  const groups = useMemo(() => groupReputations(reputations ?? [], faction), [reputations, faction]);
  const [open, setOpen] = useState<ReadonlySet<number>>(() => initiallyOpenReputationGroups(groups));
  const note = characterReputationsNote(reputations);
  if (note) return <CharacterSectionNote>{note}</CharacterSectionNote>;

  function toggle(groupId: number) {
    const next = new Set(open);
    if (!next.delete(groupId)) next.add(groupId);
    setOpen(next);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {groups.map((group) => (
        <CharacterReputationGroup group={group} isOpen={open.has(group.id)} key={group.id} onToggle={() => toggle(group.id)} />
      ))}
    </View>
  );
}
