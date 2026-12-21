import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import { buildFarmPlan } from "@mygamingassistant/api-client/wow/lib/farm/buildFarmPlan";
import type { FarmData } from "@mygamingassistant/api-client/wow/types/farm/farmData";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { useTheme } from "@platform/mobile";
import { useCallback, useContext, useMemo, useRef, type ComponentRef } from "react";
import { Text, View } from "react-native";
import { focusForScreenReader } from "../../../utils/screenReaderFocus";
import { ScrollBackContext } from "../shared/ScrollBackContext";
import FarmHeader from "./FarmHeader";
import FarmMaterialCard from "./FarmMaterialCard";
import FarmMaterialNav from "./FarmMaterialNav";
import FarmPlayerCard from "./FarmPlayerCard";

interface FarmPlanViewProps {
  entry: RecipeEntry;
  data: FarmData;
  fitsOnly: boolean;
  onFitsOnly: (next: boolean) => void;
}

/** One recipe's materials, each with where to get it, and a strip to jump between them. */
export default function FarmPlanView({ entry, data, fitsOnly, onFitsOnly }: FarmPlanViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [{ faction, zoneId, level }] = usePlayerSettings();
  const icons = useWowIconFile();
  const iconFile = icons.status === "ready" ? icons.data : null;
  const materials = useMemo(() => buildFarmPlan({ entry, data, faction }), [entry, data, faction]);
  const scrollBack = useContext(ScrollBackContext);
  const sections = useRef(new Map<number, ComponentRef<typeof View>>());
  const headings = useRef(new Map<number, ComponentRef<typeof Text>>());
  const jump = useCallback(
    (itemId: number) => {
      const section = sections.current.get(itemId);
      if (!section) return;
      scrollBack(section);
      focusForScreenReader(headings.current.get(itemId));
    },
    [scrollBack],
  );
  return (
    <View style={{ gap: spacing.lg }}>
      <FarmHeader entry={entry} icons={iconFile} />
      <FarmPlayerCard fitsOnly={fitsOnly} onFitsOnly={onFitsOnly} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FARM_TEXT.recipeAmounts}</Text>
      <FarmMaterialNav faction={faction} icons={iconFile} materials={materials} onJump={jump} />
      {materials.map((material) => (
        <View
          collapsable={false}
          key={material.id}
          ref={(node) => {
            if (node) sections.current.set(material.id, node);
            else sections.current.delete(material.id);
          }}
        >
          <FarmMaterialCard
            faction={faction}
            farm={data.farm}
            fitsOnly={fitsOnly}
            headingRef={(node) => {
              if (node) headings.current.set(material.id, node);
              else headings.current.delete(material.id);
            }}
            icons={iconFile}
            level={level}
            material={material}
            onJump={jump}
            zoneId={zoneId}
          />
        </View>
      ))}
    </View>
  );
}
