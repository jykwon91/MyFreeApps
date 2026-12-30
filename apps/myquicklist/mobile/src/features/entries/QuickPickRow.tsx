import { ChipButton, useTheme } from "@platform/mobile";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { ScrollView } from "react-native";
import { TEST_IDS } from "../../constants/testIds";

interface QuickPickRowProps {
  lists: readonly QuickList[];
  onPick: (listId: string) => void;
}

/** One-tap buttons under an Unsorted note, one per list, scrolling sideways. A tap files the note there. */
export default function QuickPickRow({ lists, onPick }: QuickPickRowProps) {
  const { spacing } = useTheme();
  return (
    <ScrollView
      accessibilityLabel={ENTRY_COPY.quickPickGroup}
      contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.xs }}
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      testID={TEST_IDS.quickPick}
    >
      {lists.map((list) => (
        <ChipButton accessibilityLabel={ENTRY_COPY.quickPickLabel(list.name)} key={list.id} label={list.name} onPress={() => onPick(list.id)} />
      ))}
    </ScrollView>
  );
}
