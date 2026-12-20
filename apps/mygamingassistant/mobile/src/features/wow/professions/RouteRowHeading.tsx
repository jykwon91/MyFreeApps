import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { Confidence } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, ROW_STATE, type RowState } from "../../../constants/wowProfessions";
import ProvenanceBadge from "../shared/ProvenanceBadge";

interface RouteRowHeadingProps {
  /** "70–95". */
  range: string;
  state: RowState;
  confidence: Confidence;
  /** Shown beside the range: usually the recipe's name. */
  children: ReactNode;
}

/** The top line of a route row: the skill range, what it is, "You are here" when it is yours, and "Unconfirmed" when the row is. */
export default function RouteRowHeading({ range, state, confidence, children }: RouteRowHeadingProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
      <Text style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.full, overflow: "hidden", backgroundColor: colors.muted, fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>
        {range}
      </Text>
      {children}
      {state === ROW_STATE.current ? (
        <Text style={{ paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.sm, overflow: "hidden", backgroundColor: colors.primary, fontSize: fontSize.sm, color: colors.primaryForeground }}>
          {PROFESSIONS_MESSAGES.youAreHere}
        </Text>
      ) : null}
      {confidence === "unconfirmed" ? <ProvenanceBadge provenance={PROVENANCE.unconfirmed} /> : null}
    </View>
  );
}
