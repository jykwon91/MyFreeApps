import { CRATE_SORT_CHOICES } from "@mygamingassistant/api-client/wow/data/professions/crates/crateSortOptions";
import type { CrateSort } from "@mygamingassistant/api-client/wow/types/crates/crateSort";
import { View } from "react-native";
import { sortChoiceLabel } from "../../../utils/professionSortChoice";
import ItemSortButton from "../items/ItemSortButton";

interface CrateFilterBarProps {
  sort: CrateSort;
  onOpenSort: () => void;
}

/** Just the Sort button: a crate page filters by tier and search, so it has no Filters button. */
export default function CrateFilterBar({ sort, onOpenSort }: CrateFilterBarProps) {
  return (
    <View style={{ flexDirection: "row" }}>
      <ItemSortButton current={sortChoiceLabel(CRATE_SORT_CHOICES, sort)} onPress={onOpenSort} />
    </View>
  );
}
