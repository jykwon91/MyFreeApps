import { useWhereEntry } from "@mygamingassistant/api-client/wow/hooks/useWhereEntry";
import type { PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { placeLabel, type Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import { whereSentence } from "@mygamingassistant/api-client/wow/worldMap/whereSentence";
import { FormField, FormSheet, LoadingButton, useTheme } from "@platform/mobile";
import { AccessibilityInfo, Text, View } from "react-native";
import { MAP_MESSAGES, MAP_TEST_IDS } from "../../../constants/wowMap";
import PlayerSettingsFields from "../shared/PlayerSettingsFields";

interface WhereSheetProps {
  isOpen: boolean;
  onClose: () => void;
  data: WorldMapData;
  places: readonly Place[];
  settings: PlayerSettings;
  changeSettings: (change: Partial<PlayerSettings>) => void;
}

/**
 * "Where are you?", then your faction, class and level: everything the nearest lists are worked out from. A place
 * that could be several asks which; a misspelt one offers its spelling. Saving a spot says so and closes the sheet.
 */
export default function WhereSheet({ isOpen, onClose, data, places, settings, changeSettings }: WhereSheetProps) {
  const { colors, spacing, fontSize } = useTheme();
  const entry = useWhereEntry({
    data,
    places,
    zoneId: settings.zoneId,
    position: settings.position,
    onSet: (zoneId, position, spot) => {
      changeSettings({ zoneId, position });
      AccessibilityInfo.announceForAccessibility(MAP_MESSAGES.positionSaved(whereSentence(data, places, zoneId, position, spot.approximate)));
      onClose();
    },
  });
  const { typed, choice } = entry;
  const offered = choice?.options ?? typed.suggestions;
  const at = choice?.position ?? typed.position;
  return (
    <FormSheet isOpen={isOpen} onRequestClose={onClose} title={MAP_MESSAGES.whereSheetTitle}>
      <View style={{ gap: spacing.md }} testID={MAP_TEST_IDS.whereSheet}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {whereSentence(data, places, settings.zoneId, settings.position, entry.current?.approximate ?? false)}
        </Text>
        <FormField
          autoCapitalize="words"
          autoCorrect={false}
          error={entry.error ?? undefined}
          label={MAP_MESSAGES.whereField}
          onChangeText={entry.setText}
          onSubmitEditing={entry.submit}
          placeholder={MAP_MESSAGES.wherePlaceholder}
          returnKeyType="done"
          value={entry.text}
        />
        {typed.didYouMean ? (
          <LoadingButton onPress={entry.takeSpelling} variant="ghost">
            {MAP_MESSAGES.whereDidYouMean(typed.didYouMean)}
          </LoadingButton>
        ) : null}
        {choice ? (
          <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {MAP_MESSAGES.whereWhich}
          </Text>
        ) : null}
        {offered.map((place) => (
          <LoadingButton key={place.id} onPress={() => entry.choosePlace(place, at)} variant="secondary">
            {placeLabel(place)}
          </LoadingButton>
        ))}
        <LoadingButton disabled={!entry.text.trim()} onPress={entry.submit}>
          {MAP_MESSAGES.whereSet}
        </LoadingButton>
        <PlayerSettingsFields faction={{ value: settings.faction, onChange: (faction) => changeSettings({ faction }) }} />
      </View>
    </FormSheet>
  );
}
