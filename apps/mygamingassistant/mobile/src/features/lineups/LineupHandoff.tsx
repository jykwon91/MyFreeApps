import { Skeleton, useOpenWebsite, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { WEB_BASE_URL } from "../../constants/api";

/** Leaves for the games tab and opens the lineup's page on the website. */
export default function LineupHandoff({ id }: { id: string }) {
  const router = useRouter();
  const openWebsite = useOpenWebsite();
  const { spacing } = useTheme();
  useEffect(() => {
    router.replace("/");
    void openWebsite(WEB_BASE_URL, `/lineups/${id}`);
  }, [id, router, openWebsite]);
  return (
    <View style={{ padding: spacing.lg }}>
      <Skeleton height={spacing.xl} />
    </View>
  );
}
