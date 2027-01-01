import { ROUTE_LAYER_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import type { RouteDrawing } from "@mygamingassistant/api-client/wow/types/mapLayers/routeDrawing";
import type { RouteEndMark } from "@mygamingassistant/api-client/wow/types/mapLayers/routeEndMark";
import { memo } from "react";
import { Circle, G } from "react-native-svg";
import { MAP_CANVAS, MAP_TEST_IDS } from "../../../constants/wowMap";
import { MAP_LABEL_TEXT } from "../../../constants/wowMapMarkerColors";
import { MAP_ROUTE, MAP_ROUTE_COLORS } from "../../../constants/wowMapRoute";
import OutlinedSvgText from "./OutlinedSvgText";

interface RouteEndsLayerProps {
  drawing: RouteDrawing;
  /** Screen points per art pixel: the marks keep their size on the screen at any zoom. */
  perPixel: number;
  /** The phone's text size, as a multiple of the normal one: the names grow with it. */
  textScale: number;
}

/** The trip's start (A, green) and destination (B, red), each with its name over it, like the website's. */
function RouteEndsLayer({ drawing, perPixel, textScale }: RouteEndsLayerProps) {
  const unit = (points: number) => points / perPixel;
  function mark(end: RouteEndMark, letter: string, fill: string, testID: string) {
    return (
      <G testID={testID}>
        <Circle cx={end.at.px} cy={end.at.py} fill={fill} r={unit(MAP_ROUTE.endRadius)} stroke={MAP_ROUTE_COLORS.endRing} strokeWidth={unit(MAP_ROUTE.markStrokeWidth)} />
        <OutlinedSvgText fill={MAP_ROUTE_COLORS.endText} fontSize={unit(MAP_ROUTE.endLetterSize)} fontWeight="bold" outline={0} text={letter} x={end.at.px} y={end.at.py + unit(MAP_ROUTE.markTextDrop)} />
        <OutlinedSvgText fill={MAP_LABEL_TEXT} fontSize={unit(MAP_ROUTE.nameSize * textScale)} fontWeight="bold" outline={unit(MAP_CANVAS.strokeWidth)} text={end.end.label} x={end.at.px} y={end.at.py - unit(MAP_ROUTE.endRadius + MAP_ROUTE.nameGap)} />
      </G>
    );
  }
  return (
    <G>
      {drawing.a ? mark(drawing.a, ROUTE_LAYER_COPY.startMark, MAP_ROUTE_COLORS.start, MAP_TEST_IDS.routeStart) : null}
      {drawing.b ? mark(drawing.b, ROUTE_LAYER_COPY.endMark, MAP_ROUTE_COLORS.end, MAP_TEST_IDS.routeEnd) : null}
    </G>
  );
}

export default memo(RouteEndsLayer);
