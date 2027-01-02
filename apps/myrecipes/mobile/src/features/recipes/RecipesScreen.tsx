import { SessionPendingScreen, UnreadableSession, useSession, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { View } from "react-native";
import OwnRecipesList from "./OwnRecipesList";
import RecipesSignedOut from "./RecipesSignedOut";

/**
 * The Recipes tab: the signed-in user's own recipes. Signed out there is nothing to list, so the tab
 * offers sign-in in its place.
 */
export default function RecipesScreen() {
  const { colors, spacing } = useTheme();
  const { state } = useSession();
  const router = useRouter();

  if (state.status === "restoring") return <SessionPendingScreen />;
  if (state.status === "signedIn") return <OwnRecipesList key={state.email} />;
  return (
    <View style={{ flex: 1, padding: spacing.lg, backgroundColor: colors.background }}>
      {state.status === "unreadable" ? (
        <UnreadableSession onSignInInstead={() => router.push("/sign-in")} />
      ) : (
        <RecipesSignedOut />
      )}
    </View>
  );
}
