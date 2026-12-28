import { Text, TextInput, View } from "react-native";
import { SKELETON_DATE_BUTTONS, SKELETON_DATE_SAMPLE, SKELETON_SWITCH_HEIGHT, SKELETON_SWITCH_WIDTH } from "../constants/formSkeleton";
import { OPTION_SHEET_ROW_HEIGHT } from "../constants/optionSheet";
import { useScaledFieldHeight } from "../hooks/useScaledFieldHeight";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { FormControlSkeletonProps } from "../types/FormControlSkeletonProps";
import FactSkeleton from "./FactSkeleton";
import SkeletonOver from "./SkeletonOver";

const BLANK = " ";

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
export default function FormControlSkeleton({ control, label, value, hint }: FormControlSkeletonProps) {
  const { spacing, fontSize } = useTheme();
  const noteMinHeight = useScaledFieldHeight(typeof control === "object" && "multiline" in control ? control.multiline : 0);

  if (control === "fact") return <FactSkeleton label={label} />;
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
        <View style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, paddingHorizontal: spacing.md }}>
          <Text style={{ flex: 1, fontSize: fontSize.md }}>{value ?? BLANK}</Text>
          <Text style={{ fontSize: fontSize.md }}>›</Text>
        </View>
      </SkeletonOver>
    );
  }
  if (control === "switch") {
    return (
      <SkeletonOver testID="form-skeleton-switch">
        <View style={{ minHeight: MIN_TOUCH_TARGET, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: fontSize.md }}>{label ?? BLANK}</Text>
            {hint === undefined ? null : <Text style={{ fontSize: fontSize.sm }}>{hint}</Text>}
          </View>
          <View style={{ width: SKELETON_SWITCH_WIDTH, height: SKELETON_SWITCH_HEIGHT }} />
        </View>
      </SkeletonOver>
    );
  }
  if (control === "button") {
    return (
      <SkeletonOver testID="form-skeleton-button">
        <View style={{ minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", borderWidth: 1, paddingHorizontal: spacing.lg }}>
          <Text style={{ fontSize: fontSize.sm, fontWeight: "500" }}>{label ?? BLANK}</Text>
        </View>
      </SkeletonOver>
    );
  }
  if (control === "date") {
    return (
      <View style={{ gap: spacing.xs }}>
        <SkeletonOver testID="form-skeleton-date-value">
          <Text style={{ fontSize: fontSize.md }}>{SKELETON_DATE_SAMPLE}</Text>
        </SkeletonOver>
        <SkeletonOver testID="form-skeleton-date">
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {SKELETON_DATE_BUTTONS.map((button) => (
              <View key={button} style={{ flex: 1, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", borderWidth: 1, paddingHorizontal: spacing.lg }}>
                <Text style={{ fontSize: fontSize.sm, fontWeight: "500" }}>{button}</Text>
              </View>
            ))}
          </View>
        </SkeletonOver>
      </View>
    );
  }
  if ("choice" in control) {
    return (
      <SkeletonOver testID="form-skeleton-choice">
        <View style={{ borderWidth: 1 }}>
          {control.choice.map((option) => (
            <View key={option} style={{ minHeight: OPTION_SHEET_ROW_HEIGHT, justifyContent: "center", paddingHorizontal: spacing.lg, borderBottomWidth: 1 }}>
              <Text style={{ fontSize: fontSize.md }}>{option}</Text>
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
