import { View, type TextStyle } from "react-native";
import { amountRangeParts } from "../../utils/amountRangeParts";
import FitMoney from "./FitMoney";

interface FitMoneyRangeProps {
  children: string;
  style: TextStyle & { fontSize: number };
  testID?: string;
}

/**
 * A range like "$1,501–$1,830" that can only break after its dash, never inside a figure: each figure is a FitMoney of its
 * own, so a figure too wide for the line shrinks instead of splitting ("$1,00" over "0,000" reads as another number), and the
 * high figure drops to the next line when both don't fit side by side. The screen-reader label is the parent's.
 */
export default function FitMoneyRange({ children, style, testID }: FitMoneyRangeProps) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", flexShrink: 1, minWidth: 0 }} testID={testID}>
      {amountRangeParts(children).map((part) => (
        <FitMoney key={part} style={style}>
          {part}
        </FitMoney>
      ))}
    </View>
  );
}
