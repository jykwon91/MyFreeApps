import { View } from "react-native";
import { useTheme } from "../theme/useTheme";
import type { FormFieldSkeletonProps } from "../types/FormFieldSkeletonProps";
import { isFormSkeletonHinted, isFormSkeletonParagraph, isFormSkeletonSection } from "../utils/formSkeletonField";
import FormControlSkeleton from "./FormControlSkeleton";
import TextLineSkeleton from "./TextLineSkeleton";

/**
 * Stands in for one thing a form draws: a label line over the control (as `FormField`, `PickerField`,
 * `OptionalDateField` and `ChoiceGroup` draw them), its hint, a paragraph, or a section. Every line is laid out from
 * the form's own text size and words, so the form doesn't jump when it loads.
 */
export default function FormFieldSkeleton({ field }: FormFieldSkeletonProps) {
  const { colors, spacing, fontSize } = useTheme();

  if (isFormSkeletonParagraph(field)) {
    return <TextLineSkeleton fontSize={fontSize.sm} testID="form-skeleton-paragraph" text={field.paragraph} />;
  }
  if (isFormSkeletonSection(field)) {
    const { heading, fields } = field.section;
    return (
      <View style={{ gap: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.background }}>
        <TextLineSkeleton fontSize={fontSize.md} fontWeight="600" testID="form-skeleton-heading" text={heading} width="60%" />
        {fields.map((inner, index) => (
          <FormFieldSkeleton key={index} field={inner} />
        ))}
      </View>
    );
  }
  const hinted = isFormSkeletonHinted(field);
  const control = hinted ? field.control : field;
  const labelSize = control === "date" ? fontSize.sm : fontSize.xs;
  const hasLabel = control !== "switch" && control !== "fact";
  return (
    <View style={{ gap: spacing.xs }}>
      {hasLabel ? <TextLineSkeleton fontSize={labelSize} fontWeight="500" testID="form-skeleton-label" width="30%" /> : null}
      <FormControlSkeleton control={control} />
      {hinted ? <TextLineSkeleton fontSize={fontSize[field.hintSize ?? "xs"]} testID="form-skeleton-hint" text={field.hint} /> : null}
    </View>
  );
}
