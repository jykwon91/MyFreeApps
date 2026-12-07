import { formatFactionCount } from "@mygamingassistant/api-client/wow/lib/character/characterReputation";
import type { CharacterReputationGroup as ReputationGroup } from "@mygamingassistant/api-client/wow/types/character/characterReputationGroup";
import { CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { Text, View } from "react-native";
import { CHARACTER_CHEVRON_SIZE, CHARACTER_MESSAGES, CHARACTER_TEST_IDS } from "../../../../constants/wowCharacter";
import CharacterReputationRow from "./CharacterReputationRow";

interface CharacterReputationGroupProps {
  group: ReputationGroup;
  isOpen: boolean;
  onToggle: () => void;
}

/** One header of the reputation pane: its name and how many factions, and a tap that shows them. */
export default function CharacterReputationGroup({ group, isOpen, onToggle }: CharacterReputationGroupProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  const count = formatFactionCount(group.reputations.length);
  return (
    <View style={{ borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.background }} testID={CHARACTER_TEST_IDS.reputationGroup}>
      <CollapsibleHeader
        action={<Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />}
        actionLabel={CHARACTER_MESSAGES.reputationGroupLabel(group.name, count)}
        aside={<Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{count}</Text>}
        isOpen={isOpen}
        onToggle={onToggle}
        style={{ paddingHorizontal: spacing.md }}
        title={group.name}
      />
      {isOpen
        ? group.reputations.map((reputation) => <CharacterReputationRow groupId={group.id} key={reputation.id} reputation={reputation} />)
        : null}
    </View>
  );
}
