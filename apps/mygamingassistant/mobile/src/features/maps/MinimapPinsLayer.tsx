import { Fragment } from "react";
import { Circle, Text as SvgText } from "react-native-svg";
import { MINIMAP_COLORS, MINIMAP_PIN, MINIMAP_VIEW_BOX } from "../../constants/minimap";
import type { MinimapCluster } from "../../types/MinimapCluster";
import { clusterKind, clusterLineups } from "../../utils/minimapPins";

interface MinimapPinsLayerProps {
  clusters: readonly MinimapCluster[];
  /** The lineup whose pins stand out, or null. */
  focusedLineupId: string | null;
  /** Units of the minimap's square per point on the screen, so pins keep their size at any zoom. */
  unitsPerPoint: number;
}

/** The pins over the picture: a dot per lineup end (blue for where you stand, orange for where it lands), a numbered badge where several are too close to touch apart. */
export default function MinimapPinsLayer({ clusters, focusedLineupId, unitsPerPoint }: MinimapPinsLayerProps) {
  const unit = (points: number) => points * unitsPerPoint;
  return clusters.map((cluster) => {
    const cx = cluster.x * MINIMAP_VIEW_BOX;
    const cy = cluster.y * MINIMAP_VIEW_BOX;
    const isFocused = cluster.pins.some((pin) => pin.lineupId === focusedLineupId);
    const lineupCount = clusterLineups(cluster.pins).length;
    const isSingle = lineupCount === 1;
    const kind = clusterKind(cluster.pins);
    const fill = kind ? MINIMAP_COLORS[kind] : MINIMAP_COLORS.mixed;
    const radius = isSingle ? MINIMAP_PIN.pinRadius : MINIMAP_PIN.clusterRadius;
    return (
      <Fragment key={cluster.pins[0].key}>
        {isSingle && cluster.pins[0].isGuess && !isFocused ? (
          <Circle
            cx={cx}
            cy={cy}
            fill="none"
            opacity={0.5}
            r={unit(MINIMAP_PIN.guessRingRadius)}
            stroke={fill}
            strokeDasharray={`${unit(MINIMAP_PIN.guessDash)} ${unit(MINIMAP_PIN.guessDash * 0.75)}`}
            strokeWidth={unit(MINIMAP_PIN.strokeWidth)}
          />
        ) : null}
        {isFocused ? <Circle cx={cx} cy={cy} fill={MINIMAP_COLORS.highlight} opacity={0.3} r={unit(MINIMAP_PIN.highlightRadius + radius)} /> : null}
        <Circle
          cx={cx}
          cy={cy}
          fill={fill}
          r={unit(radius)}
          stroke={isFocused ? MINIMAP_COLORS.highlight : MINIMAP_COLORS.pinStroke}
          strokeWidth={unit(isFocused ? MINIMAP_PIN.highlightStrokeWidth : MINIMAP_PIN.strokeWidth)}
          testID={isSingle ? `minimap-pin-${cluster.pins[0].key}` : `minimap-cluster-${cluster.pins[0].key}`}
        />
        {isSingle ? null : (
          <SvgText
            fill={MINIMAP_COLORS.clusterCount}
            fontSize={unit(MINIMAP_PIN.clusterCountSize)}
            fontWeight="700"
            textAnchor="middle"
            x={cx}
            y={cy + unit(MINIMAP_PIN.clusterCountDrop)}
          >
            {lineupCount}
          </SvgText>
        )}
      </Fragment>
    );
  });
}
