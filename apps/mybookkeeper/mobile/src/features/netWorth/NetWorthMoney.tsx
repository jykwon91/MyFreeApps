import { useState } from "react";
import { Text, type TextLayoutEvent, type TextStyle } from "react-native";
import { NET_WORTH_MONEY_FIT_MARGIN, NET_WORTH_MONEY_MIN_FONT_SCALE } from "../../constants/netWorth";

interface NetWorthMoneyProps {
  children: string;
  style: TextStyle & { fontSize: number };
  testID?: string;
}

/**
 * An amount that shrinks until it fits on one line, so it is never split mid-number. It is laid out freely first; if that
 * wrapped it, the size is cut by the ratio of the room it had to the room it needed. The platform's own shrink-to-fit
 * did nothing for it on iOS at the largest text size. The smallest size is NET_WORTH_MONEY_MIN_FONT_SCALE, low enough
 * for an amount up to NET_WORTH_MONEY_WORST_CASE on a 320-point screen; below that it keeps one line and is clipped,
 * never replaced by "...". Android: not verified.
 */
export default function NetWorthMoney({ children, style, testID }: NetWorthMoneyProps) {
  const [fit, setFit] = useState({ text: children, scale: 1 });
  const scale = fit.text === children ? fit.scale : 1;
  const atFloor = scale <= NET_WORTH_MONEY_MIN_FONT_SCALE;

  function shrinkIfWrapped(event: TextLayoutEvent) {
    const { lines } = event.nativeEvent;
    if (lines.length < 2 || atFloor) return;
    const room = Math.max(...lines.map((line) => line.width));
    const needed = lines.reduce((sum, line) => sum + line.width, 0);
    setFit({ text: children, scale: Math.max(NET_WORTH_MONEY_MIN_FONT_SCALE, scale * (room / needed) * NET_WORTH_MONEY_FIT_MARGIN) });
  }

  return (
    <Text
      ellipsizeMode="clip"
      numberOfLines={atFloor ? 1 : undefined}
      onTextLayout={shrinkIfWrapped}
      style={[style, { flexShrink: 1, fontSize: style.fontSize * scale }]}
      testID={testID}
    >
      {children}
    </Text>
  );
}
