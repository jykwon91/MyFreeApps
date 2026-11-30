import { EmptyState } from "@platform/mobile";
import { router } from "expo-router";
import type { HomeNothingYetProps } from "../../types/HomeNothingYetProps";

export default function HomeNothingYet({ canWrite }: HomeNothingYetProps) {
  return (
    <EmptyState
      action={canWrite ? { label: "Take a photo", onPress: () => router.push("/camera") } : undefined}
      body={canWrite ? "Snap a receipt and I'll start your books." : "Numbers will show up here once someone adds a document."}
      heading="Nothing here yet"
    />
  );
}
