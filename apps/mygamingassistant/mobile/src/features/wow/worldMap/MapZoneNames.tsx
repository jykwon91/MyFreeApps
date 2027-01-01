import { percentToArtPixel } from "@mygamingassistant/api-client/wow/worldMap/artPixel";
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
  /** The phone's text size, as a multiple of the normal one. */
  textScale: number;
}

/** Zone names and level ranges on a continent, outlined to read on any art; they keep their size at any zoom. */
function MapZoneNames({ labels, perPixel, textScale }: MapZoneNamesProps) {
  const unit = (points: number) => points / perPixel;
  const textUnit = (points: number) => unit(points * textScale);
  return (
    <G>
      {labels.map((label) => {
        const { px: x, py: y } = percentToArtPixel(label.x, label.y);
        return (
          <G key={label.zoneId} testID={MAP_TEST_IDS.zoneLabel}>
            <OutlinedSvgText fill={MAP_LABEL_TEXT} fontSize={textUnit(MAP_CANVAS.zoneNameSize)} fontWeight="600" outline={unit(MAP_CANVAS.strokeWidth)} text={label.name} x={x} y={y} />
            {label.detail ? <OutlinedSvgText fill={MAP_LABEL_DETAIL} fontSize={textUnit(MAP_CANVAS.zoneDetailSize)} outline={unit(MAP_CANVAS.strokeWidth)} text={label.detail} x={x} y={y + textUnit(MAP_CANVAS.zoneDetailDrop)} /> : null}
          </G>
        );
      })}
    </G>
  );
}

export default memo(MapZoneNames);
