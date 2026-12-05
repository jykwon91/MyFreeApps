import { CLASSES_COPY } from "@mygamingassistant/api-client/wow/data/classes/classesCopy";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import type { ClassListPath } from "../../../types/ClassListPath";
import ClassList from "../shared/ClassList";

/** A link to a class the game doesn't have: say so, with the ones it does. */
export default function UnknownClass({ name, basePath }: { name: string; basePath?: ClassListPath }) {
  const { colors, fontSize } = useTheme();
  return (
    <>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{CLASSES_COPY.unknownClass(name)}</Text>
      <ClassList basePath={basePath} replace />
    </>
  );
}
