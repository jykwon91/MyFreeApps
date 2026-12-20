import Svg, { Polygon, Polyline } from "react-native-svg";
import { TREE_ARROW_DASH, TREE_ARROW_STROKE_PX } from "../../../constants/wowTreeCellStyles";
import { useTreeCellColors } from "../../../hooks/useTreeCellColors";
import type { TreeArrowLine } from "../../../types/TreeArrowLine";

interface TreeArrowsProps {
  width: number;
  height: number;
  lines: readonly TreeArrowLine[];
}

/** A tree's arrows under its cells, in the success colour once what they point from is met. A screen reader skips them: each cell says what it needs. */
export default function TreeArrows({ width, height, lines }: TreeArrowsProps) {
  const { arrows } = useTreeCellColors();
  return (
    <Svg accessibilityElementsHidden height={height} importantForAccessibility="no-hide-descendants" pointerEvents="none" style={{ position: "absolute", left: 0, top: 0 }} width={width}>
      {lines.map(({ key, line, head, isMet, isDashed }) => {
        const color = isMet ? arrows.met : arrows.unmet;
        return [
          <Polyline fill="none" key={`${key}-line`} points={line} stroke={color} strokeDasharray={isDashed ? TREE_ARROW_DASH : undefined} strokeWidth={TREE_ARROW_STROKE_PX} />,
          head ? <Polygon fill={color} key={`${key}-head`} points={head} stroke={color} strokeWidth={0} /> : null,
        ];
      })}
    </Svg>
  );
}
