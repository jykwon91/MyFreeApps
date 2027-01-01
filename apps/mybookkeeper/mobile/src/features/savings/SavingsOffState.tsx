import { SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import HomeCard from "../home/HomeCard";
import SavingsResearchToggleButton from "./SavingsResearchToggleButton";

interface SavingsOffStateProps {
  /** Only someone who can write sees the switch; for everyone else, and until the role is known, it is a note. */
  canWrite: boolean;
}

/** Research is off: what turning it on sends, and to whom, right above the switch. */
export default function SavingsOffState({ canWrite }: SavingsOffStateProps) {
  const { colors, fontSize } = useTheme();
  const bodyStyle = { color: colors.mutedForeground, fontSize: fontSize.sm };
  if (!canWrite) {
    return (
      <HomeCard testID="savings-off" title={MSG.offTitleViewer}>
        <Text style={bodyStyle}>{MSG.offBodyViewer}</Text>
      </HomeCard>
    );
  }
  return (
    <HomeCard testID="savings-off" title={MSG.offTitle}>
      <Text style={bodyStyle}>{MSG.offBody}</Text>
      <SavingsResearchToggleButton turnOn />
    </HomeCard>
  );
}
