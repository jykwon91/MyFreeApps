import type { AdviceLine } from "@mygamingassistant/api-client/wow/types/advisor/adviceLine";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import PreBisPlace from "../preBis/PreBisPlace";
import AdviceRefView from "./AdviceRefView";

/** One step or list entry: the words, what they name, and where. */
export default function AdviceLineView({ line }: { line: AdviceLine }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      {line.text ? <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{line.text}</Text> : null}
      {line.refs?.map((ref, index) => <AdviceRefView advice={ref} key={`${ref.kind}-${ref.name}-${index}`} />)}
      {line.spot !== undefined ? <PreBisPlace spot={line.spot} /> : null}
    </View>
  );
}
