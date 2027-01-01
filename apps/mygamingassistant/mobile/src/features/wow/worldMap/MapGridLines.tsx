import { MAP_H, MAP_W } from "@mygamingassistant/api-client/wow/data/worldMap/mapViewer";
import { percentToArtPixel } from "@mygamingassistant/api-client/wow/worldMap/artPixel";
import { useTheme } from "@platform/mobile";
import { G, Line } from "react-native-svg";
import { MAP_CANVAS } from "../../../constants/wowMap";

const STEPS = Array.from({ length: 100 / MAP_CANVAS.gridStep - 1 }, (_, i) => (i + 1) * MAP_CANVAS.gridStep);

/** When the map picture fails: the 10% grid the coordinates are read on, so the pins still mean something. */
export default function MapGridLines({ perPixel }: { perPixel: number }) {
  const { colors } = useTheme();
  const width = MAP_CANVAS.gridStrokeWidth / perPixel;
  return (
    <G stroke={colors.border} strokeWidth={width}>
      {STEPS.map((step) => {
        const { px } = percentToArtPixel(step, 0);
        return <Line key={`x${step}`} x1={px} x2={px} y1={0} y2={MAP_H} />;
      })}
      {STEPS.map((step) => {
        const { py } = percentToArtPixel(0, step);
        return <Line key={`y${step}`} x1={0} x2={MAP_W} y1={py} y2={py} />;
      })}
    </G>
  );
}
