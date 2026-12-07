import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { useTalentClass } from "@mygamingassistant/api-client/wow/hooks/useTalentClass";
import { talentSetKey, talentSetLabel } from "@mygamingassistant/api-client/wow/lib/character/characterTalents";
import type { CharacterTalents } from "@mygamingassistant/api-client/wow/types/character/characterTalents";
import { SectionError, SegmentedControl, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { CHARACTER_MESSAGES } from "../../../../constants/wowCharacter";
import CharacterTalentSetBody from "./CharacterTalentSetBody";
import CharacterTalentsSkeleton from "./CharacterTalentsSkeleton";

interface CharacterTalentSetsProps {
  classId: WowClassId;
  level: number;
  talents: CharacterTalents;
}

/** Each saved set, once the class's trees (their own chunk of data) have loaded. A failed load is asked for again here. */
export default function CharacterTalentSets({ classId, level, talents }: CharacterTalentSetsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const state = useTalentClass(classId);
  const [selected, setSelected] = useState(0);
  // A refresh can leave fewer sets than there were: the one shown is the last that is still there, and that becomes the choice.
  const shown = Math.min(selected, talents.groups.length - 1);
  if (selected !== shown) setSelected(shown);
  const group = talents.groups[shown];
  const sets = talents.groups.map((each, index) => ({ value: String(index), label: talentSetLabel(each.active, talents.groups.length) ?? "" }));
  // Said when the set changes: what is under the switch is the only thing that does.
  useAnnouncement(sets.length > 1 ? sets[shown]?.label : undefined, "polite", { onChangeOnly: true });
  if (state.status === "loading") return <CharacterTalentsSkeleton />;
  if (state.status === "error") {
    return (
      <SectionError
        isRetrying={state.retrying}
        message={CHARACTER_COPY.talentTreesFailed}
        onRetry={state.retry}
        retryLabel={CHARACTER_MESSAGES.retry}
        retryingLabel={CHARACTER_MESSAGES.retrying}
      />
    );
  }
  return (
    <View style={{ gap: spacing.lg }}>
      {sets.length > 1 ? (
        <SegmentedControl accessibilityLabel={CHARACTER_MESSAGES.talentSets} onChange={(value) => setSelected(Number(value))} segments={sets} value={String(shown)} />
      ) : null}
      <CharacterTalentSetBody classId={classId} group={group} key={talentSetKey(shown, group)} level={level} trees={state.data.trees} />
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{CHARACTER_COPY.talentsNote}</Text>
    </View>
  );
}
