import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import type { Racial } from "@mygamingassistant/api-client/wow/types/races/racial";
import { CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { View } from "react-native";
import { REMOVED_CHEVRON_SIZE } from "../../../constants/wowRaces";
import RacialItem from "./RacialItem";

/** "Removed in Forever (2): Diplomacy, …", closed until asked for. */
export default function RemovedRacials({ racials }: { racials: readonly Racial[] }) {
  const { colors, spacing } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  if (racials.length === 0) return null;
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View style={{ gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}>
      <CollapsibleHeader
        action={<Chevron color={colors.foreground} size={REMOVED_CHEVRON_SIZE} />}
        isOpen={isOpen}
        onToggle={() => setIsOpen((value) => !value)}
        title={`${RACES_COPY.removedHeading(racials.length)} ${racials.map((r) => r.name).join(", ")}`}
      />
      {isOpen ? racials.map((racial) => <RacialItem key={racial.key} racial={racial} />) : null}
    </View>
  );
}
