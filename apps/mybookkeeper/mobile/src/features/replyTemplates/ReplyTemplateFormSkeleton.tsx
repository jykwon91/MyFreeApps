import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useScaledFieldHeight, useTheme } from "@platform/mobile";
import { REPLY_TEMPLATE_BODY_MIN_HEIGHT, REPLY_TEMPLATE_MESSAGES } from "../../constants/replyTemplates";

export default function ReplyTemplateFormSkeleton() {
  const { spacing } = useTheme();
  const body = useScaledFieldHeight(REPLY_TEMPLATE_BODY_MIN_HEIGHT);
  return (
    <LoadingRegion label={REPLY_TEMPLATE_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="reply-template-form-skeleton">
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={body} />
    </LoadingRegion>
  );
}
