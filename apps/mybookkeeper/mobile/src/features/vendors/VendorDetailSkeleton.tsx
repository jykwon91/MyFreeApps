import { View } from "react-native";
import { LoadingRegion, Skeleton, TextLineSkeleton, useTheme } from "@platform/mobile";
import { VENDOR_MESSAGES } from "../../constants/vendors";
import FactSkeleton from "../shell/FactSkeleton";

export default function VendorDetailSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={VENDOR_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="vendor-detail-skeleton">
      <View style={{ gap: spacing.xs }}>
        <TextLineSkeleton fontSize={fontSize.xl} fontWeight="600" width="70%" />
        <TextLineSkeleton fontSize={fontSize.md} width="30%" />
      </View>
      <FactSkeleton />
      <FactSkeleton />
      <Skeleton height={80} />
    </LoadingRegion>
  );
}
