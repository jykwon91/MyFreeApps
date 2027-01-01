import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import type { ResolvedEnd } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { FormField, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import ArrowUpDown from "lucide-react-native/icons/arrow-up-down";
import { Pressable, Text, View } from "react-native";
import { PRESSED_OPACITY, UNAVAILABLE_OPACITY } from "../../../../constants/wowFade";
import { DIRECTIONS_TEST_IDS } from "../../../../constants/wowDirections";
import type { EndpointDraftState } from "../../../../types/EndpointDraftState";
import type { EndpointField } from "../../../../types/EndpointField";
import TextLink from "../../shared/TextLink";

interface DirectionsEndpointsProps {
  from: ResolvedEnd | null;
  to: ResolvedEnd;
  /** From is where you are saved to be, so there is nothing to set. */
  fromIsMe: boolean;
  endpoint: EndpointDraftState;
  /** What the last Enter in a box couldn't make of what's typed. */
  error: string | null;
  onType: (field: EndpointField, text: string) => void;
  onSubmit: (field: EndpointField) => void;
  onSwap: () => void;
  onSetAsMyLocation: () => void;
}

/**
 * From and To, like a maps app, with Swap beside them. While one is being typed in, the other, Swap and what's said under them step
 * aside, so the matches have the room (the keyboard takes most of a small screen). Each box stays where it is in the tree, so
 * the one being typed in keeps its focus.
 */
export default function DirectionsEndpoints({ from, to, fromIsMe, endpoint, error, onType, onSubmit, onSwap, onSetAsMyLocation }: DirectionsEndpointsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const editing = endpoint.draft?.field ?? null;

  function box(field: EndpointField, label: string, testID: string) {
    return (
      <FormField
        autoCapitalize="words"
        autoCorrect={false}
        error={editing === field ? (error ?? undefined) : undefined}
        label={label}
        onBlur={() => endpoint.blur(field)}
        onChangeText={(text) => onType(field, text)}
        onFocus={() => endpoint.focus(field)}
        onSubmitEditing={() => onSubmit(field)}
        placeholder={DIRECTIONS_COPY.endpointPlaceholder}
        returnKeyType="go"
        selectTextOnFocus
        testID={testID}
        value={endpoint.textOf(field)}
      />
    );
  }

  return (
    <View style={{ gap: spacing.sm }} testID={DIRECTIONS_TEST_IDS.fields}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={{ flex: 1, gap: spacing.sm }}>
          {editing !== "to" ? box("from", DIRECTIONS_COPY.from, DIRECTIONS_TEST_IDS.from) : null}
          {editing !== "from" ? box("to", DIRECTIONS_COPY.to, DIRECTIONS_TEST_IDS.to) : null}
        </View>
        {editing === null ? (
          <Pressable
            accessibilityLabel={DIRECTIONS_COPY.swap}
            accessibilityRole="button"
            accessibilityState={{ disabled: !from }}
            disabled={!from}
            onPress={onSwap}
            style={({ pressed }) => ({
              width: MIN_TOUCH_TARGET,
              height: MIN_TOUCH_TARGET,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: MIN_TOUCH_TARGET / 2,
              borderWidth: 1,
              borderColor: colors.border,
              opacity: !from ? UNAVAILABLE_OPACITY : pressed ? PRESSED_OPACITY : 1,
            })}
            testID={DIRECTIONS_TEST_IDS.swap}
          >
            <ArrowUpDown color={colors.foreground} size={fontSize.lg} />
          </Pressable>
        ) : null}
      </View>
      {editing === null && from ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{from.detail}</Text> : null}
      {editing === null && from && !fromIsMe ? <TextLink isAction label={DIRECTIONS_COPY.setAsMyLocation} onPress={onSetAsMyLocation} /> : null}
      {editing === null && to.note ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{to.note}</Text> : null}
    </View>
  );
}
