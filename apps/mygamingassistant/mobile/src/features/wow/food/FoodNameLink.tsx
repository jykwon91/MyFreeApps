import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { FoodRecord } from "@mygamingassistant/api-client/wow/types/food";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { FOOD_PAGE_PATH, FOOD_ROW_ICON_SIZE } from "../../../constants/wowFood";
import { useFoodLinkSearch } from "../../../hooks/useFoodLinkSearch";
import GameIcon from "../shared/GameIcon";
import LinkRow from "../shared/LinkRow";
import WowLink from "../shared/WowLink";

interface FoodNameLinkProps {
  food: Pick<FoodRecord, "id" | "name">;
  /** What a screen reader reads for the whole row: the name and what the food does. */
  label: string;
  isLarge?: boolean;
}

/** A food's icon and name, which opens the food's page carrying the question being asked. */
export default function FoodNameLink({ food, label, isLarge = false }: FoodNameLinkProps) {
  const { colors, fontSize } = useTheme();
  const icons = useWowIconFile();
  const search = useFoodLinkSearch();
  return (
    <WowLink href={`${FOOD_PAGE_PATH}/${food.id}${search}`}>
      {(open) => (
        <LinkRow
          label={label}
          leading={<GameIcon icon={icons.status === "ready" ? itemIcon(food.id, icons.data) : null} kind="item" size={FOOD_ROW_ICON_SIZE} />}
          onPress={open}
        >
          <Text style={{ fontSize: isLarge ? fontSize.lg : fontSize.md, fontWeight: "600", color: colors.primary }}>{food.name}</Text>
        </LinkRow>
      )}
    </WowLink>
  );
}
