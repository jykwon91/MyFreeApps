import { View } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { FormFieldSkeletonProps } from "../types/FormFieldSkeletonProps";
import { isFormSkeletonFieldSpec, isFormSkeletonParagraph, isFormSkeletonRow, isFormSkeletonSection } from "../utils/formSkeletonField";
import FormControlSkeleton from "./FormControlSkeleton";
import TextLineSkeleton from "./TextLineSkeleton";

/** What a form draws after a required field's label. */
const REQUIRED_MARK = " *";

/** The controls that carry their words inside themselves, with no label line above. */
const UNLABELLED_CONTROLS = ["switch", "fact", "button"];

/**
 * Stands in for one thing a form draws: a label line over the control (as `FormField`, `PickerField`,
 * `OptionalDateField` and `ChoiceGroup` draw them), its hint, a paragraph, a row or a section. Every line is laid out
 * from the form's own text size and words, so the form doesn't jump when it loads.
 */
export default function FormFieldSkeleton({ field }: FormFieldSkeletonProps) {
  const { colors, spacing, fontSize } = useTheme();

  if (isFormSkeletonParagraph(field)) {
    return (
      <View style={field.tight ? { marginTop: -spacing.sm } : undefined}>
        <TextLineSkeleton fontSize={fontSize[field.size ?? "sm"]} fontWeight={field.weight} testID="form-skeleton-paragraph" text={field.paragraph} />
      </View>
    );
  }
  if (isFormSkeletonRow(field)) {
    return (
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        {field.row.map((item, index) => (
          <View key={index} style={{ flex: item.flex }}>
            <FormFieldSkeleton field={item.field} />
          </View>
        ))}
      </View>
    );
  }
  if (isFormSkeletonSection(field)) {
    const { heading, fields } = field.section;
    return (
      <View style={{ gap: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
        <TextLineSkeleton fontSize={fontSize.md} fontWeight="600" testID="form-skeleton-heading" text={heading} width="60%" />
        {fields.map((inner, index) => (
          <FormFieldSkeleton key={index} field={inner} />
        ))}
      </View>
    );
  }
  const spec = isFormSkeletonFieldSpec(field) ? field : { control: field };
  const { control, label, required, value, hint, hintSize = "xs" } = spec;
  const hasLabelLine = typeof control !== "string" || !UNLABELLED_CONTROLS.includes(control);
  const labelText = label === undefined ? undefined : `${label}${required ? REQUIRED_MARK : ""}`;
  return (
    <View style={{ gap: spacing.xs }}>
      {hasLabelLine ? (
        <TextLineSkeleton fontSize={control === "date" ? fontSize.sm : fontSize.xs} fontWeight="500" testID="form-skeleton-label" text={labelText} width="30%" />
      ) : null}
      <FormControlSkeleton control={control} hint={hint} label={label} value={value} />
      {hint === undefined || control === "switch" ? null : <TextLineSkeleton fontSize={fontSize[hintSize]} testID="form-skeleton-hint" text={hint} />}
    </View>
  );
}
