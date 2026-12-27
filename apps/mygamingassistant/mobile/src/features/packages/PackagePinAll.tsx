import { usePackageMap } from "@mygamingassistant/api-client/hooks/usePackageMap";
import { usePinAllLineupPackageMutation } from "@mygamingassistant/api-client/store/lineupPackagesApi";
import type { Game, LineupPackage } from "@mygamingassistant/api-client/types/game";
import { LoadingButton, useTheme, useToast } from "@platform/mobile";
import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { PIN_ALL_MESSAGES } from "../../constants/boardPins";
import { usePins } from "../../hooks/usePins";

interface PackagePinAllProps {
  pkg: LineupPackage;
  /** Undefined while the games load; null once they have and the package's game isn't among them. */
  game: Game | null | undefined;
}

/**
 * Pins every lineup of a package for round mode, where the package's own map and side keep their pins. The package screen
 * waits for the package's map before it draws this, so the button is only ever off for a map the game doesn't list.
 */
export default function PackagePinAll({ pkg, game }: PackagePinAllProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();
  const [pinAll] = usePinAllLineupPackageMutation();
  const { map, failed } = usePackageMap(pkg, game);
  const pins = usePins(game?.slug ?? "", map?.slug ?? "", pkg.side);

  function openRoundMode(gameSlug: string, mapSlug: string): void {
    router.push({ pathname: "/[gameSlug]/[mapSlug]", params: { gameSlug, mapSlug, side: pkg.side === "any" ? undefined : pkg.side, round: "1" } });
  }

  async function pinPackage(): Promise<void> {
    if (!game || !map) return;
    try {
      const result = await pinAll(pkg.id).unwrap();
      pins.pinMany(result.lineup_ids);
      const message = result.lineup_ids.length === 1 ? PIN_ALL_MESSAGES.pinnedOne : PIN_ALL_MESSAGES.pinnedMany(result.lineup_ids.length);
      showToast(message, "success", { label: PIN_ALL_MESSAGES.openRoundMode, onPress: () => openRoundMode(game.slug, map.slug) });
    } catch {
      showToast(PIN_ALL_MESSAGES.pinFailed, "error");
    }
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <LoadingButton disabled={!map || pkg.lineup_ids.length === 0} loadingText={PIN_ALL_MESSAGES.loadingText} onPress={pinPackage} variant="secondary">
        {PIN_ALL_MESSAGES.label}
      </LoadingButton>
      {failed ? <Text style={{ fontSize: fontSize.sm, color: colors.destructiveText }}>{PIN_ALL_MESSAGES.failed}</Text> : null}
    </View>
  );
}
