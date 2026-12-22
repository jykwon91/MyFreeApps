import type { ArtPixel } from "@mygamingassistant/api-client/wow/types/mapLayers/artPixel";
import { memo } from "react";
import { Circle, G } from "react-native-svg";
import { MAP_CANVAS, MAP_TEST_IDS } from "../../../constants/wowMap";
import { MAP_DESTINATION_COLOR, MAP_LABEL_SHADOW, MAP_LABEL_TEXT, MAP_MARKER_RING, MAP_YOU_COLOR, MAP_YOU_HALO } from "../../../constants/wowMapMarkerColors";
import type { MapPinTarget } from "../../../types/MapPinTarget";
import { mapMarkerColor } from "../../../utils/mapMarkerColor";
import OutlinedSvgText from "./OutlinedSvgText";

interface MapPinsProps {
  pins: readonly MapPinTarget[];
  selectedId: string | null;
  /** The selected pin's name, drawn beside it. */
  selectedName: string | null;
  /** Where you are on this map (art pixels); null when it isn't on it. */
  you: ArtPixel | null;
  /** A link's spot and its name. */
  destination: (ArtPixel & { label: string }) | null;
  /** Screen points per art pixel: pins keep their size on the screen at any zoom. */
  perPixel: number;
  /** The phone's text size, as a multiple of the normal one: the picked place's name grows with it. */
  textScale: number;
}

/** The pins, numbered clusters and you, drawn over the art. Not reachable one by one: the map is one element, and the List tab names them all. */
function MapPins({ pins, selectedId, selectedName, you, destination, perPixel, textScale }: MapPinsProps) {
  const unit = (points: number) => points / perPixel;
  const nameSize = unit(MAP_CANVAS.pinNameSize * textScale);
  const stroke = unit(MAP_CANVAS.strokeWidth);
  const selected = pins.find((pin) => pin.members.length === 1 && pin.id === selectedId);
  return (
    <G>
      {pins.map((pin) => {
        if (pin === selected) return null;
        const color = mapMarkerColor(pin.members[0].className);
        if (pin.members.length > 1) {
          return (
            <G key={`cluster-${pin.id}`} testID={MAP_TEST_IDS.cluster}>
              <Circle cx={pin.px} cy={pin.py} fill={color} r={unit(MAP_CANVAS.clusterRadius)} stroke={MAP_MARKER_RING} strokeWidth={stroke} />
              <OutlinedSvgText fill={MAP_LABEL_TEXT} fontSize={unit(MAP_CANVAS.clusterCountSize)} fontWeight="bold" outline={stroke * MAP_CANVAS.clusterCountOutlineFactor} text={String(pin.members.length)} x={pin.px} y={pin.py + unit(MAP_CANVAS.clusterCountDrop)} />
            </G>
          );
        }
        return <Circle key={pin.id} cx={pin.px} cy={pin.py} fill={color} r={unit(MAP_CANVAS.pinRadius)} stroke={MAP_MARKER_RING} strokeWidth={stroke} testID={MAP_TEST_IDS.marker} />;
      })}
      {selected ? (
        <G testID={MAP_TEST_IDS.marker}>
          <Circle cx={selected.px} cy={selected.py} fill={MAP_LABEL_SHADOW} fillOpacity={MAP_CANVAS.selectedRingOpacity} r={unit(MAP_CANVAS.selectedRingRadius)} stroke={MAP_MARKER_RING} strokeWidth={stroke * MAP_CANVAS.selectedStrokeFactor} />
          <Circle cx={selected.px} cy={selected.py} fill={mapMarkerColor(selected.members[0].className)} r={unit(MAP_CANVAS.selectedPinRadius)} stroke={MAP_MARKER_RING} strokeWidth={stroke} />
          {selectedName ? (
            <OutlinedSvgText fill={MAP_LABEL_TEXT} fontSize={nameSize} fontWeight="bold" outline={stroke} text={selectedName} x={selected.px} y={selected.py - unit(MAP_CANVAS.selectedRingRadius + MAP_CANVAS.pinNameGap)} />
          ) : null}
        </G>
      ) : null}
      {destination ? (
        <G testID={MAP_TEST_IDS.destination}>
          <Circle cx={destination.px} cy={destination.py} fill={MAP_DESTINATION_COLOR} r={unit(MAP_CANVAS.selectedPinRadius)} stroke={MAP_MARKER_RING} strokeWidth={stroke} />
          <OutlinedSvgText fill={MAP_LABEL_TEXT} fontSize={nameSize} fontWeight="bold" outline={stroke} text={destination.label} x={destination.px} y={destination.py - unit(MAP_CANVAS.selectedRingRadius + MAP_CANVAS.pinNameGap)} />
        </G>
      ) : null}
      {you ? (
        <G testID={MAP_TEST_IDS.you}>
          <Circle cx={you.px} cy={you.py} fill={MAP_YOU_HALO} r={unit(MAP_CANVAS.youHaloRadius)} />
          <Circle cx={you.px} cy={you.py} fill={MAP_YOU_COLOR} r={unit(MAP_CANVAS.youRadius)} stroke={MAP_MARKER_RING} strokeWidth={stroke} />
        </G>
      ) : null}
    </G>
  );
}

export default memo(MapPins);
