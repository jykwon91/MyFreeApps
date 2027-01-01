import { ChipButton, useLargeText, useTheme } from "@platform/mobile";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { ScrollView, View } from "react-native";
import { TEST_IDS } from "../../constants/testIds";

interface QuickPickRowProps {
  lists: readonly QuickList[];
  onPick: (listId: string) => void;
}

/**
 * One-tap buttons under an Unsorted note, one per list: a strip that scrolls sideways, or at a large text size a
 * stack so none is off screen. A tap files the note there.
 */
export default function QuickPickRow({ lists, onPick }: QuickPickRowProps) {
  const { spacing } = useTheme();
  const isLargeText = useLargeText();
  const buttons = lists.map((list) => (
    <ChipButton accessibilityLabel={ENTRY_COPY.quickPickLabel(list.name)} key={list.id} label={list.name} onPress={() => onPick(list.id)} />
  ));
  return (
    <View accessibilityLabel={ENTRY_COPY.quickPickGroup} accessibilityRole="group" testID={TEST_IDS.quickPick}>
      {isLargeText ? (
        <View style={{ alignItems: "flex-start", gap: spacing.sm, paddingVertical: spacing.xs }}>{buttons}</View>
      ) : (
        <ScrollView
          contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.xs }}
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
        >
          {buttons}
        </ScrollView>
      )}
    </View>
  );
}
