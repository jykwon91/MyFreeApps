import { LoadingRegion, SectionError, Skeleton } from "@platform/mobile";
import { PICKER_LOAD_MESSAGES } from "../../constants/pickerLoad";
import type { PropertySplitLoadingProps } from "../../types/PropertySplitLoadingProps";

/** Where the split goes while the property names load, or when they couldn't. */
export default function PropertySplitLoading({ loadError }: PropertySplitLoadingProps) {
  if (loadError) return <SectionError {...loadError} />;
  return (
    <LoadingRegion label={PICKER_LOAD_MESSAGES.propertiesLoading}>
      <Skeleton height={72} />
    </LoadingRegion>
  );
}
