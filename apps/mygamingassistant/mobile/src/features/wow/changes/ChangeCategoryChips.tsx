import { CHANGE_INDEX } from "@mygamingassistant/api-client/wow/data/changes/changeIndex";
import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { changeCategoryOptions } from "@mygamingassistant/api-client/wow/lib/changes/changeCategoryOptions";
import type { ChangeCategory } from "@mygamingassistant/api-client/wow/types/changes/changeCategory";
import { ChipButton, SEGMENT_GROUP_ROLE, useTheme } from "@platform/mobile";
import { ScrollView } from "react-native";
import { CHANGES_TEST_IDS } from "../../../constants/wowChanges";

const OPTIONS = changeCategoryOptions(CHANGE_INDEX.counts);

interface ChangeCategoryChipsProps {
  category: ChangeCategory;
  onPick: (category: ChangeCategory) => void;
}

/** The main switch, always in view: one category at a time, each chip with how many rows it holds, in one row that slides sideways. */
export default function ChangeCategoryChips({ category, onPick }: ChangeCategoryChipsProps) {
  const { spacing } = useTheme();
  return (
    <ScrollView
      accessibilityLabel={CHANGES_COPY.categoryLegend}
      accessibilityRole={SEGMENT_GROUP_ROLE.radio}
      contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      testID={CHANGES_TEST_IDS.categories}
    >
      {OPTIONS.map(({ id, label }) => (
        <ChipButton
          accessibilityLabel={`${CHANGES_COPY.categoryLegend}: ${label}`}
          isChecked={id === category}
          isSingleChoice
          key={id}
          label={label}
          onPress={() => onPick(id)}
        />
      ))}
    </ScrollView>
  );
}
