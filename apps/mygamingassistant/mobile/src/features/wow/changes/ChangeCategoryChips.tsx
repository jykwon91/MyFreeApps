import { CHANGE_CATEGORIES } from "@mygamingassistant/api-client/wow/data/changes/changeCategories";
import { CHANGE_INDEX } from "@mygamingassistant/api-client/wow/data/changes/changeIndex";
import { CHANGES_COPY } from "@mygamingassistant/api-client/wow/data/changes/changesCopy";
import { changeCategoryOptions } from "@mygamingassistant/api-client/wow/lib/changes/changeCategoryOptions";
import type { ChangeCategory } from "@mygamingassistant/api-client/wow/types/changes/changeCategory";
import { View } from "react-native";
import FilterChipRow from "../../../components/filters/FilterChipRow";
import { CHANGES_TEST_IDS } from "../../../constants/wowChanges";

const OPTIONS = changeCategoryOptions(CHANGE_INDEX.counts).map(({ id, label }) => ({ value: id, label }));

interface ChangeCategoryChipsProps {
  category: ChangeCategory;
  onPick: (category: ChangeCategory) => void;
}

/** The main switch, always in view: one category at a time, each chip with how many rows it holds. */
export default function ChangeCategoryChips({ category, onPick }: ChangeCategoryChipsProps) {
  return (
    <View testID={CHANGES_TEST_IDS.categories}>
      <FilterChipRow
        label={CHANGES_COPY.categoryLegend}
        onToggle={(value) => {
          const picked = CHANGE_CATEGORIES.find((id) => id === value);
          if (picked) onPick(picked);
        }}
        options={OPTIONS}
        selected={[category]}
        single
      />
    </View>
  );
}
