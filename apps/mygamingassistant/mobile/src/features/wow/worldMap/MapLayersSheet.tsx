import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { MAP_LAYER_DEF_BY_ID } from "@mygamingassistant/api-client/wow/data/worldMap/layerCatalog";
import type { MapLayersState } from "@mygamingassistant/api-client/wow/hooks/useMapLayers";
import type { LayerCounts } from "@mygamingassistant/api-client/wow/types/mapLayers/layerCounts";
import { layerCountText, layerLabel } from "@mygamingassistant/api-client/wow/worldMap/layerMarkers";
import { LoadingButton, SheetHeader, SheetModal, SheetScrollView, SwitchRow, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SHEET_DONE_LABEL } from "../../../constants/sheet";
import { MAP_MESSAGES, MAP_TEST_IDS } from "../../../constants/wowMap";
import { PHONE_MAP_LAYER_GROUPS } from "../../../constants/wowMapLayers";

interface MapLayersSheetProps {
  isOpen: boolean;
  onClose: () => void;
  mapName: string;
  mapLayers: MapLayersState;
  counts: LayerCounts;
  classId: WowClassId;
  /** A search's "Show all" results are drawn in place of the layers. */
  isSearchShown: boolean;
}

/** Which kinds of place the map draws, grouped as on the website, with how many each has on this map. Remembered on the phone. */
export default function MapLayersSheet({ isOpen, onClose, mapName, mapLayers, counts, classId, isSearchShown }: MapLayersSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { layers } = mapLayers.settings;
  return (
    <SheetModal isOpen={isOpen} onRequestClose={onClose} testID={MAP_TEST_IDS.layersSheet}>
      <SheetHeader actions={[{ label: SHEET_DONE_LABEL, onPress: onClose }]} title={MAP_MESSAGES.layersTitle(mapName)} />
      <SheetScrollView contentContainerStyle={{ gap: spacing.md, padding: spacing.lg }}>
        {isSearchShown ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MAP_MESSAGES.layersSearchNote}</Text> : null}
        {PHONE_MAP_LAYER_GROUPS.map((group) => (
          <View key={group.id} style={{ gap: spacing.xs }}>
            <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
              {group.label}
            </Text>
            {group.layers.map((id) => {
              const def = MAP_LAYER_DEF_BY_ID.get(id);
              if (!def) return null;
              return (
                <SwitchRow
                  key={id}
                  label={`${layerLabel(def, classId)} (${layerCountText(counts[id], false)})`}
                  onValueChange={(on) => mapLayers.setLayers([id], on)}
                  value={layers[id]}
                />
              );
            })}
          </View>
        ))}
        <LoadingButton disabled={mapLayers.atDefaults} onPress={mapLayers.reset} variant="secondary">
          {MAP_MESSAGES.layersDefaults}
        </LoadingButton>
      </SheetScrollView>
    </SheetModal>
  );
}
