import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RESUME_MESSAGES as MESSAGES } from "../../constants/resume";
import { RESUME_START_SKELETON_ROWS } from "../../constants/resumeSkeleton";

/** The start panel's shape while the uploads load: its line of guidance, the resume rows, the Start button, and the upload button with its hint. */
export default function ResumeStartSkeleton() {
  const { spacing, radius } = useTheme();
  return (
    <LoadingRegion label={MESSAGES.loadingResumes} style={{ gap: spacing.md }} testID="resume-start-skeleton">
      <Skeleton height={14} width="90%" />
      <View style={{ gap: spacing.sm }}>
        {Array.from({ length: RESUME_START_SKELETON_ROWS }, (_, index) => (
          <Skeleton borderRadius={radius.md} height={64} key={index} testID="skeleton-resume-job" />
        ))}
      </View>
      <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} />
      <View style={{ alignItems: "center", gap: spacing.xs }}>
        <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} width="100%" />
        <Skeleton height={12} width="60%" />
      </View>
    </LoadingRegion>
  );
}
