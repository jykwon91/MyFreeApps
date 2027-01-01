import { G, Text as SvgText } from "react-native-svg";
import { MAP_LABEL_SHADOW } from "../../../constants/wowMapMarkerColors";

interface OutlinedSvgTextProps {
  text: string;
  x: number;
  y: number;
  fill: string;
  fontSize: number;
  fontWeight?: "normal" | "600" | "bold";
  /** The dark outline's width, in the drawing's units. */
  outline: number;
}

/** Map text that reads on any art: a dark outline drawn first, the text over it. */
export default function OutlinedSvgText({ text, x, y, fill, fontSize, fontWeight = "normal", outline }: OutlinedSvgTextProps) {
  const common = { x, y, fontSize, fontWeight, textAnchor: "middle" as const };
  return (
    <G>
      <SvgText {...common} fill={MAP_LABEL_SHADOW} stroke={MAP_LABEL_SHADOW} strokeLinejoin="round" strokeWidth={outline}>
        {text}
      </SvgText>
      <SvgText {...common} fill={fill}>
        {text}
      </SvgText>
    </G>
  );
}
