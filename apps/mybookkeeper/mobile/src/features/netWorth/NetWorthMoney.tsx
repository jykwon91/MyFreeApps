import { Text, type TextStyle } from "react-native";
import { NET_WORTH_MONEY_MIN_FONT_SCALE } from "../../constants/netWorth";

interface NetWorthMoneyProps {
  children: string;
  style: TextStyle;
  testID?: string;
}

/**
 * An amount on one line that shrinks to fit, so it is never split mid-number. The floor is low enough that an amount up to
 * NET_WORTH_MONEY_WORST_CASE fits a 320-point screen at the largest text size; a bigger one is clipped, never replaced by "...".
 */
export default function NetWorthMoney({ children, style, testID }: NetWorthMoneyProps) {
  return (
    <Text adjustsFontSizeToFit ellipsizeMode="clip" minimumFontScale={NET_WORTH_MONEY_MIN_FONT_SCALE} numberOfLines={1} style={style} testID={testID}>
      {children}
    </Text>
  );
}
