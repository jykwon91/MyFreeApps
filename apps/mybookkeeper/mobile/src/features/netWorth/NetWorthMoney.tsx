import { Text, type TextStyle } from "react-native";
import { NET_WORTH_MONEY_MIN_FONT_SCALE, NET_WORTH_MONEY_WORST_CASE } from "../../constants/netWorth";

interface NetWorthMoneyProps {
  children: string;
  style: TextStyle & { fontSize: number };
  testID?: string;
}

const ZERO_WIDTH_SPACE = "​";

/**
 * An amount on one line that shrinks until it fits, down to NET_WORTH_MONEY_MIN_FONT_SCALE of its size. That floor fits
 * NET_WORTH_MONEY_WORST_CASE in the headline at the largest text size on the narrowest screen. flexShrink and minWidth 0 are
 * what let iOS shrink it: without them the text's width isn't bounded by its row and nothing shrinks. A longer amount than
 * that is shown at the floor size and wraps after a comma instead, so no digit is ever hidden or replaced by "...". The
 * screen-reader label is the parent's, so the invisible break characters are never read out. Android: not verified.
 */
export default function NetWorthMoney({ children, style, testID }: NetWorthMoneyProps) {
  if (children.length > NET_WORTH_MONEY_WORST_CASE.length) {
    return (
      <Text style={[style, { flexShrink: 1, minWidth: 0, fontSize: style.fontSize * NET_WORTH_MONEY_MIN_FONT_SCALE }]} testID={testID}>
        {children.replaceAll(",", `,${ZERO_WIDTH_SPACE}`)}
      </Text>
    );
  }
  return (
    <Text adjustsFontSizeToFit minimumFontScale={NET_WORTH_MONEY_MIN_FONT_SCALE} numberOfLines={1} style={[style, { flexShrink: 1, minWidth: 0 }]} testID={testID}>
      {children}
    </Text>
  );
}
