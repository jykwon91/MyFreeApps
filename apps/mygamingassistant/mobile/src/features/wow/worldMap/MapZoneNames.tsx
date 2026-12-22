import { MAP_H, MAP_W } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import type { ZoneLabel } from "@mygamingassistant/api-client/wow/types/mapLayers/zoneLabel";
import { memo } from "react";
import { G } from "react-native-svg";
import { MAP_CANVAS, MAP_TEST_IDS } from "../../../constants/wowMap";
import OutlinedSvgText from "./OutlinedSvgText";
import { MAP_LABEL_DETAIL, MAP_LABEL_TEXT } from "../../../constants/wowMapMarkerColors";

interface MapZoneNamesProps {
  /** The labels that fit at this zoom (`placeZoneLabels`). */
  labels: readonly ZoneLabel[];
  perPixel: number;
}

/** Zone names and level ranges on a continent, outlined to read on any art; they keep their size at any zoom. */
function MapZoneNames({ labels, perPixel }: MapZoneNamesProps) {
  const unit = (points: number) => points / perPixel;
  return (
    <G>
      {labels.map((label) => {
        const x = (label.x / 100) * MAP_W;
        const y = (label.y / 100) * MAP_H;
        return (
          <G key={label.zoneId} testID={MAP_TEST_IDS.zoneLabel}>
            <OutlinedSvgText fill={MAP_LABEL_TEXT} fontSize={unit(12)} fontWeight="600" outline={unit(MAP_CANVAS.strokeWidth)} text={label.name} x={x} y={y} />
            {label.detail ? <OutlinedSvgText fill={MAP_LABEL_DETAIL} fontSize={unit(11)} outline={unit(MAP_CANVAS.strokeWidth)} text={label.detail} x={x} y={y + unit(13)} /> : null}
          </G>
        );
      })}
    </G>
  );
}

export default memo(MapZoneNames);
