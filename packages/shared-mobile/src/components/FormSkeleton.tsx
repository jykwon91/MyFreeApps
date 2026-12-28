import { useTheme } from "../theme/useTheme";
import type { FormSkeletonProps } from "../types/FormSkeletonProps";
import FormFieldSkeleton from "./FormFieldSkeleton";
import LoadingRegion from "./LoadingRegion";

/** The loading state of a create or edit form: its fields as labelled bars, in the order and sizes the form draws them. */
export default function FormSkeleton({ fields, label, testID }: FormSkeletonProps) {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={label} style={{ gap: spacing.lg, padding: spacing.lg }} testID={testID}>
      {fields.map((field, index) => (
        <FormFieldSkeleton key={index} field={field} />
      ))}
    </LoadingRegion>
  );
}
