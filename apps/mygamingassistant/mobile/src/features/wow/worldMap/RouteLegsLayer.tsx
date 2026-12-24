import { ROUTE_STROKE } from "@mygamingassistant/api-client/wow/data/worldMap/routeLayer";
import type { RouteDrawing } from "@mygamingassistant/api-client/wow/types/mapLayers/routeDrawing";
import { scaledDashOf } from "@mygamingassistant/api-client/wow/worldMap/routeLayer";
import { memo } from "react";
import { Circle, G, Polyline } from "react-native-svg";
import { MAP_ROUTE, MAP_ROUTE_COLORS } from "../../../constants/wowMapRoute";
import { MAP_TEST_IDS } from "../../../constants/wowMap";
import { routePointList } from "../../../utils/routePointList";
import OutlinedSvgText from "./OutlinedSvgText";

interface RouteLegsLayerProps {
  drawing: RouteDrawing;
  /** Screen points per art pixel: the lines and marks keep their size on the screen at any zoom. */
  perPixel: number;
}

/** The trip's legs (walks solid, flights dashed, boats dotted; the highlighted one amber and thicker, over the rest) and its numbered stops. */
function RouteLegsLayer({ drawing, perPixel }: RouteLegsLayerProps) {
  const unit = (points: number) => points / perPixel;
  const { legs, stops, highlight } = drawing;
  const widthOf = (number: number, normal: number, highlighted: number) => unit(number === highlight ? highlighted : normal);
  return (
    <G>
      {legs.map((leg) => (
        <Polyline key={`halo-${leg.number}`} fill="none" points={routePointList(leg.points)} stroke={MAP_ROUTE_COLORS.halo} strokeLinecap="round" strokeLinejoin="round" strokeWidth={widthOf(leg.number, ROUTE_STROKE.halo, ROUTE_STROKE.highlightHalo)} />
      ))}
      {legs.map((leg) => (
        <Polyline
          key={`leg-${leg.number}`}
          fill="none"
          points={routePointList(leg.points)}
          stroke={leg.number === highlight ? MAP_ROUTE_COLORS.highlight : MAP_ROUTE_COLORS.leg}
          strokeDasharray={scaledDashOf(leg.kind, perPixel)}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={widthOf(leg.number, ROUTE_STROKE.leg, ROUTE_STROKE.highlightLeg)}
          testID={MAP_TEST_IDS.routeLeg}
        />
      ))}
      {stops.map(({ stop, at }) => (
        <G key={`stop-${stop.number}`} testID={MAP_TEST_IDS.routeStop}>
          <Circle cx={at.px} cy={at.py} fill={MAP_ROUTE_COLORS.stopFill} r={unit(MAP_ROUTE.stopRadius)} stroke={MAP_ROUTE_COLORS.stopStroke} strokeWidth={unit(MAP_ROUTE.markStrokeWidth)} />
          <OutlinedSvgText fill={MAP_ROUTE_COLORS.stopText} fontSize={unit(MAP_ROUTE.stopNumberSize)} fontWeight="bold" outline={0} text={String(stop.number)} x={at.px} y={at.py + unit(MAP_ROUTE.markTextDrop)} />
        </G>
      ))}
    </G>
  );
}

export default memo(RouteLegsLayer);
