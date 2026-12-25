import { Text, type TextStyle } from "react-native";
import { NET_WORTH_MONEY_MIN_FONT_SCALE } from "../../constants/netWorth";

interface NetWorthMoneyProps {
  children: string;
  style: TextStyle;
  testID?: string;
}

/** An amount on one line that shrinks to fit: at the largest text size it is never split mid-number or clipped. */
export default function NetWorthMoney({ children, style, testID }: NetWorthMoneyProps) {
  return (
    <Text adjustsFontSizeToFit minimumFontScale={NET_WORTH_MONEY_MIN_FONT_SCALE} numberOfLines={1} style={style} testID={testID}>
      {children}
    </Text>
  );
}
