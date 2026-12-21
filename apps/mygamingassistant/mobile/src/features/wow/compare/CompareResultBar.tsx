import type { CompareResult } from "@mygamingassistant/api-client/wow/scoring/scoreTypes";
import { LoadingButton, PinnedBar, useTheme } from "@platform/mobile";
import { useContext, type ComponentRef, type RefObject } from "react";
import { Text, View } from "react-native";
import { useKeyboardState } from "react-native-keyboard-controller";
import { COMPARE_MESSAGES, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import { ScrollBackContext } from "../shared/ScrollBackContext";
import CompareHeadline from "./CompareHeadline";

interface CompareResultBarProps {
  result: CompareResult;
  resultRef: RefObject<ComponentRef<typeof View> | null>;
}

/** Under the screen while it scrolls: the answer so far, and a way to the full result past the cards. Out of the way of the keyboard. */
export default function CompareResultBar({ result, resultRef }: CompareResultBarProps) {
  const { colors, spacing, fontSize } = useTheme();
  const scrollBack = useContext(ScrollBackContext);
  const isKeyboardOpen = useKeyboardState((state) => state.isVisible);
  if (isKeyboardOpen) return null;
  return (
    <PinnedBar bottomSpacing={spacing.md} style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
      <View style={{ gap: spacing.sm }} testID={COMPARE_TEST_IDS.resultBar}>
        {result.ready ? (
          <CompareHeadline result={result} size={fontSize.md} />
        ) : (
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{COMPARE_MESSAGES.resultBarEmpty}</Text>
        )}
        {result.ready ? (
          <LoadingButton
            onPress={() => {
              if (resultRef.current) scrollBack(resultRef.current);
            }}
            variant="secondary"
          >
            {COMPARE_MESSAGES.showResult}
          </LoadingButton>
        ) : null}
      </View>
    </PinnedBar>
  );
}
