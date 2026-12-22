import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import type { AskToolDataState } from "@mygamingassistant/api-client/wow/types/ask/askToolDataState";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import AskLocation from "../AskLocation";
import AskCard from "./AskCard";

/** The answer needed your location and none is saved: the World Map's own "Where are you?" sheet. */
export default function WhereAreYouCard({ tools }: { tools: AskToolDataState }) {
  const { colors, fontSize } = useTheme();
  return (
    <AskCard heading={ASK_COPY.whereHeading}>
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{ASK_COPY.whereBody}</Text>
      <AskLocation tools={tools} />
    </AskCard>
  );
}
