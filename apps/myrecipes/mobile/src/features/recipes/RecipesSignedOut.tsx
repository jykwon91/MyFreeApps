import { EmptyState } from "@platform/mobile";
import { useRouter } from "expo-router";
import { RECIPES_SIGNED_OUT } from "../../constants/recipes";

export default function RecipesSignedOut() {
  const router = useRouter();

  return (
    <EmptyState
      action={{ label: "Sign in", onPress: () => router.push("/sign-in") }}
      body={RECIPES_SIGNED_OUT.body}
      heading={RECIPES_SIGNED_OUT.heading}
    />
  );
}
