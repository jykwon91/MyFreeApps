import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { PeopleListProps } from "../../types/PeopleListProps";
import PersonCard from "./PersonCard";

export default function PeopleList({ title, people, emptyText, onEdit }: PeopleListProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {title ? (
        <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
          {title}
        </Text>
      ) : null}
      {people.length === 0 ? (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{emptyText}</Text>
      ) : (
        people.map((person) => <PersonCard key={person.id} onEdit={onEdit} person={person} />)
      )}
    </View>
  );
}
