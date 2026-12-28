import { Text, TextInput, View } from "react-native";
import { OPTION_SHEET_ROW_HEIGHT } from "../constants/optionSheet";
import { useScaledFieldHeight } from "../hooks/useScaledFieldHeight";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { FormControlSkeletonProps } from "../types/FormControlSkeletonProps";
import FactSkeleton from "./FactSkeleton";
import SkeletonOver from "./SkeletonOver";
import TextLineSkeleton from "./TextLineSkeleton";

/** The invisible twin of a `TextInput` as `FormField` draws it, laid out so the bar over it is as tall as the field. */
function InputSizer({ minHeight, isNote }: { minHeight: number; isNote: boolean }) {
  const { spacing, fontSize } = useTheme();
  return (
    <TextInput
      editable={false}
      multiline={isNote}
      style={{ minHeight, paddingHorizontal: spacing.md, paddingTop: isNote ? spacing.md : undefined, fontSize: fontSize.md }}
    />
  );
}

/** One control of a form: a bar the size of the box, row, buttons or options it stands in for, text size and all. */
export default function FormControlSkeleton({ control }: FormControlSkeletonProps) {
  const { spacing, fontSize } = useTheme();
  const noteMinHeight = useScaledFieldHeight(typeof control === "object" && "multiline" in control ? control.multiline : 0);

  if (control === "fact") return <FactSkeleton />;
  if (control === "input") {
    return (
      <SkeletonOver testID="form-skeleton-input">
        <InputSizer isNote={false} minHeight={MIN_TOUCH_TARGET} />
      </SkeletonOver>
    );
  }
  if (control === "picker") {
    return (
      <SkeletonOver testID="form-skeleton-picker">
        <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", borderWidth: 1, paddingHorizontal: spacing.md }}>
          <Text style={{ fontSize: fontSize.md }}>{" "}</Text>
        </View>
      </SkeletonOver>
    );
  }
  if (control === "switch") {
    return (
      <SkeletonOver testID="form-skeleton-switch">
        <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}>
          <Text style={{ fontSize: fontSize.md }}>{" "}</Text>
        </View>
      </SkeletonOver>
    );
  }
  if (control === "date") {
    return (
      <View style={{ gap: spacing.xs }}>
        <TextLineSkeleton fontSize={fontSize.md} testID="form-skeleton-date-value" width="50%" />
        <SkeletonOver testID="form-skeleton-date">
          <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}>
            <Text style={{ fontSize: fontSize.sm, fontWeight: "500" }}>{" "}</Text>
          </View>
        </SkeletonOver>
      </View>
    );
  }
  if ("choice" in control) {
    return (
      <SkeletonOver testID="form-skeleton-choice">
        <View style={{ borderWidth: 1 }}>
          {control.choice.map((label) => (
            <View key={label} style={{ minHeight: OPTION_SHEET_ROW_HEIGHT, justifyContent: "center", paddingHorizontal: spacing.lg, borderBottomWidth: 1 }}>
              <Text style={{ fontSize: fontSize.md }}>{label}</Text>
            </View>
          ))}
        </View>
      </SkeletonOver>
    );
  }
  return (
    <SkeletonOver testID="form-skeleton-multiline">
      <InputSizer isNote minHeight={noteMinHeight} />
    </SkeletonOver>
  );
}
