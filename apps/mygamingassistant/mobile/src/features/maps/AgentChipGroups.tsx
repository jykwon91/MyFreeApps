import type { AgentGroup } from "@mygamingassistant/api-client/types/agentGroup";
import { ChipButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";

interface AgentChipGroupsProps {
  groups: readonly AgentGroup[];
  /** The selected agent's slug; empty for none. */
  selected: string;
  onToggle: (slug: string) => void;
  /** A muted line under the chips, such as what to do before an agent is picked. */
  hint?: string;
}

/** The agent chips under their role (Duelist, Initiator, Controller, Sentinel, then any other), the way the website's picker groups them. */
export default function AgentChipGroups({ groups, selected, onToggle, hint }: AgentChipGroupsProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (groups.length === 0 && !hint) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
        {MAP_BOARD_MESSAGES.agentFilter}
      </Text>
      {groups.map((group) => (
        <View key={group.role} style={{ gap: spacing.xs }} testID={`agent-group-${group.role}`}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
            {group.role}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {group.agents.map((agent) => (
              <ChipButton
                accessibilityLabel={`${MAP_BOARD_MESSAGES.agentFilter}: ${agent.name}`}
                isChecked={selected === agent.slug}
                key={agent.slug}
                label={agent.name}
                onPress={() => onToggle(agent.slug)}
              />
            ))}
          </View>
        </View>
      ))}
      {hint ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{hint}</Text> : null}
    </View>
  );
}
