import { FormSkeleton } from "@platform/mobile";
import { EDIT_WELCOME_MANUAL_FORM_SKELETON, NEW_WELCOME_MANUAL_FORM_SKELETON } from "../../constants/formSkeletons";
import { WELCOME_MANUAL_MESSAGES } from "../../constants/welcomeManuals";
import type { WelcomeManualFormSkeletonProps } from "../../types/WelcomeManualFormSkeletonProps";

/** A new manual asks for a title, property and whether to seed it; an existing one for a title, intro and property. */
export default function WelcomeManualFormSkeleton({ isNew }: WelcomeManualFormSkeletonProps) {
  return (
    <FormSkeleton
      fields={isNew ? NEW_WELCOME_MANUAL_FORM_SKELETON : EDIT_WELCOME_MANUAL_FORM_SKELETON}
      label={WELCOME_MANUAL_MESSAGES.loadingOne}
      testID="welcome-manual-form-skeleton"
    />
  );
}
