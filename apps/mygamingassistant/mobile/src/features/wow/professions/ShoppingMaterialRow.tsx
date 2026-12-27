import { matLineSummary } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { ShoppingLine } from "@mygamingassistant/api-client/wow/types/crafting";
import { CollapsibleHeader, useTheme } from "@platform/mobile";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import { useState } from "react";
import { Text, View } from "react-native";
import { CHARACTER_CHEVRON_SIZE } from "../../../constants/wowCharacter";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS, PROFESSION_CHIP_ICON_SIZE } from "../../../constants/wowProfessions";
import { shoppingLineDetail, shoppingLineTitle } from "../../../utils/shoppingLineText";
import GameIcon from "../shared/GameIcon";
import { useWowIconFileContext } from "../shared/wowIconFileContext";
import MaterialSources from "./MaterialSources";

interface ShoppingMaterialRowProps {
  line: ShoppingLine;
  place: CraftPlace;
  professionLabel: string;
  /** Copper for the whole line; undefined = no auction price. Absent when there are no prices at all. */
  costOf: ((line: ShoppingLine) => number | undefined) | undefined;
}

/** A material with the easiest way to get it under its name; opens to every source. */
export default function ShoppingMaterialRow({ line, place, professionLabel, costOf }: ShoppingMaterialRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icons = useWowIconFileContext();
  const [isOpen, setIsOpen] = useState(false);
  const summary = matLineSummary(line.id, place, professionLabel);
  const detail = shoppingLineDetail(line, costOf);
  const Chevron = isOpen ? ChevronUp : ChevronDown;
  return (
    <View testID={`${PROFESSIONS_TEST_IDS.material}-${line.id}`}>
      <CollapsibleHeader
        action={<Chevron color={colors.mutedForeground} size={CHARACTER_CHEVRON_SIZE} />}
        actionLabel={PROFESSIONS_MESSAGES.materialActionLabel([shoppingLineTitle(line), detail].filter(Boolean).join(" "), summary)}
        below={
          <View>
            {detail ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{detail}</Text> : null}
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{summary}</Text>
          </View>
        }
        isOpen={isOpen}
        leading={<GameIcon icon={icons ? itemIcon(line.id, icons) : null} kind="item" size={PROFESSION_CHIP_ICON_SIZE} />}
        onToggle={() => setIsOpen(!isOpen)}
        title={shoppingLineTitle(line)}
      />
      {isOpen ? (
        <View style={{ paddingTop: spacing.sm, paddingBottom: spacing.md, paddingLeft: spacing.md }}>
          <MaterialSources itemId={line.id} place={place} professionLabel={professionLabel} />
        </View>
      ) : null}
    </View>
  );
}
