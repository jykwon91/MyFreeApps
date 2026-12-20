import { milestoneNpc } from "@mygamingassistant/api-client/wow/lib/milestoneNpc";
import { forFaction } from "@mygamingassistant/api-client/wow/lib/forFaction";
import type { RouteStep } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES } from "../../../constants/wowGathering";

interface RouteStepCardProps {
  step: RouteStep;
  faction: PlayerFaction;
  /** Column names for a craft step, e.g. "Where" and "Spot". */
  columns: { materials: string; source: string };
}

/** One step of a hand-written route: a skill band with where to go, or a milestone (a rank to train, a book or quest). */
export default function RouteStepCard({ step, faction, columns }: RouteStepCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const body = { fontSize: fontSize.md, color: colors.foreground };
  const npc = step.kind === "milestone" ? milestoneNpc(step, faction) : null;
  return (
    <View accessible style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: step.kind === "milestone" ? colors.muted : colors.card }}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>{GATHERING_MESSAGES.bandTitle(step.skill)}</Text>
      {step.kind === "milestone" ? (
        <>
          <Text style={muted}>{GATHERING_MESSAGES.milestone}</Text>
          <Text style={{ ...body, fontWeight: "600" }}>{step.name}</Text>
          <Text style={body}>{forFaction(step.detail, faction)}</Text>
          {npc ? (
            <Text style={body}>
              <Text style={{ fontWeight: "600" }}>{npc.name}</Text> <Text style={muted}>{npc.where}</Text>
            </Text>
          ) : null}
        </>
      ) : (
        <>
          <Text style={{ ...body, fontWeight: "600" }}>{step.name}</Text>
          {step.note ? <Text style={muted}>{step.note}</Text> : null}
          <Text style={body}>
            <Text style={muted}>{columns.materials}: </Text>
            {forFaction(step.materials, faction)}
          </Text>
          <Text style={body}>
            <Text style={muted}>{columns.source}: </Text>
            {forFaction(step.source, faction)}
          </Text>
        </>
      )}
    </View>
  );
}
