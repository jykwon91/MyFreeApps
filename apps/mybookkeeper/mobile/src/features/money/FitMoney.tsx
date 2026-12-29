import { Text, type TextStyle } from "react-native";
import { FIT_MONEY_LONG_MAX_LINES, FIT_MONEY_MIN_FONT_SCALE, FIT_MONEY_WORST_CASE } from "../../constants/fitMoney";

interface FitMoneyProps {
  children: string;
  style: TextStyle & { fontSize: number };
  testID?: string;
}

const ZERO_WIDTH_SPACE = "​";

/**
 * An amount on one line that shrinks until it fits, down to FIT_MONEY_MIN_FONT_SCALE of its size. That floor fits
 * FIT_MONEY_WORST_CASE in the headline at the largest text size on the narrowest screen. flexShrink and minWidth 0 are
 * what let iOS shrink it: without them the text's width isn't bounded by its row and nothing shrinks. A longer amount than
 * that starts at full size and wraps after a comma over up to FIT_MONEY_LONG_MAX_LINES lines, shrinking only if it needs more,
 * so it stays readable and no digit is ever hidden or replaced by "...". The
 * screen-reader label is the parent's, so the invisible break characters are never read out. Android: not verified.
 */
export default function FitMoney({ children, style, testID }: FitMoneyProps) {
  if (children.length > FIT_MONEY_WORST_CASE.length) {
    return (
      <Text
        adjustsFontSizeToFit
        minimumFontScale={FIT_MONEY_MIN_FONT_SCALE}
        numberOfLines={FIT_MONEY_LONG_MAX_LINES}
        style={[style, { flexShrink: 1, minWidth: 0 }]}
        testID={testID}
      >
        {children.replaceAll(",", `,${ZERO_WIDTH_SPACE}`)}
      </Text>
    );
  }
  return (
    <Text adjustsFontSizeToFit minimumFontScale={FIT_MONEY_MIN_FONT_SCALE} numberOfLines={1} style={[style, { flexShrink: 1, minWidth: 0 }]} testID={testID}>
      {children}
    </Text>
  );
}
