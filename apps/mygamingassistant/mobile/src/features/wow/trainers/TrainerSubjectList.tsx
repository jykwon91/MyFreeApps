import { TRAINER_SUBJECT_GROUPS } from "@mygamingassistant/api-client/wow/data/trainers/trainerSubjects";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import TrainerSubjectRow from "./TrainerSubjectRow";

/** Every class and profession under its group's heading, each opening its page. `replace` takes the screen's place, for a link that led nowhere. */
export default function TrainerSubjectList({ replace = false }: { replace?: boolean }) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFile();
  return (
    <View style={{ gap: spacing.lg }}>
      {TRAINER_SUBJECT_GROUPS.map((group) => (
        <View key={group.label}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground, textTransform: "uppercase" }}>
            {group.label}
          </Text>
          {group.subjects.map((subject) => (
            <TrainerSubjectRow icons={icons.status === "ready" ? icons.data : null} key={subject.id} replace={replace} subject={subject} />
          ))}
        </View>
      ))}
    </View>
  );
}
