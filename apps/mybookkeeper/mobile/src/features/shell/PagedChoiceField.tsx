import { ChoiceGroup, LoadingButton, LoadingRegion, SectionError, Skeleton, useScaledFieldHeight } from "@platform/mobile";
import { useMemo } from "react";
import { View } from "react-native";
import { SKELETON_CHOICE_LABEL_HEIGHT, SKELETON_CHOICE_OPTIONS_HEIGHT } from "../../constants/skeleton";
import { canLoadMore } from "../../lib/canLoadMore";
import { pickerLoadError } from "../../lib/pickerLoadError";
import type { PagedChoiceFieldProps } from "../../types/PagedChoiceFieldProps";
import type { PagedPickerLoad } from "../../types/PagedPickerLoad";
import PagedChoicesFooter from "./PagedChoicesFooter";

/**
 * An optional link to one of a person's paged records, as a choice group with "none" first. Linking is optional,
 * so a person with nothing to link sees no field and a failed load shows a retry without blocking the form.
 */
export default function PagedChoiceField<Pages extends PagedPickerLoad>({
  choices,
  value,
  onChange,
  disabled,
  label,
  noneLabel,
  loadingLabel,
  failedMessage,
  loadingMoreLabel,
  showMoreLabel,
}: PagedChoiceFieldProps<Pages>) {
  const { options, isLoading, hasData, error, refetch, loadMore } = choices;
  const withNone = useMemo(() => [{ value: "", label: noneLabel }, ...options], [options, noneLabel]);
  const labelHeight = useScaledFieldHeight(SKELETON_CHOICE_LABEL_HEIGHT);
  const optionsHeight = useScaledFieldHeight(SKELETON_CHOICE_OPTIONS_HEIGHT);

  if (isLoading) {
    return (
      <LoadingRegion label={loadingLabel}>
        <Skeleton height={labelHeight} />
        <Skeleton height={optionsHeight} />
      </LoadingRegion>
    );
  }
  if (!hasData) {
    const failure = pickerLoadError({ hasLoaded: false, error, refetch }, failedMessage);
    return failure ? <SectionError {...failure} /> : null;
  }
  if (options.length === 0) return null;
  return (
    <View>
      <ChoiceGroup disabled={disabled} label={label} onChange={onChange} options={withNone} value={value} />
      <PagedChoicesFooter choices={choices} loadingLabel={loadingMoreLabel} />
      {canLoadMore(choices) ? (
        <LoadingButton disabled={disabled} onPress={loadMore} variant="secondary">
          {showMoreLabel}
        </LoadingButton>
      ) : null}
    </View>
  );
}
