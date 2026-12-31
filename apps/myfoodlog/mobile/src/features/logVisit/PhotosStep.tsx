import { MIN_TOUCH_TARGET, LoadingButton, Thumbnail, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { PHOTO_COPY } from "../../constants/logVisit";
import { TEST_IDS } from "../../constants/testIds";
import { usePhotoDraft } from "../../hooks/usePhotoDraft";
import type { DraftPhoto } from "../../types/DraftPhoto";

interface PhotosStepProps {
  photos: readonly DraftPhoto[];
  onAdded: (photo: DraftPhoto) => void;
  onRemoved: (clientId: string) => void;
  disabled: boolean;
}

const THUMB_SIZE = 88;

/** Photos of the meal, from the library or the camera, shown as they will be kept. */
export default function PhotosStep({ photos, onAdded, onRemoved, disabled }: PhotosStepProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { isAdding, addFromLibrary, addFromCamera, remove } = usePhotoDraft({ photos, onAdded, onRemoved });
  return (
    <View style={{ gap: spacing.sm }}>
      {photos.length === 0 ? null : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {photos.map((photo) => (
            <View key={photo.client_id}>
              <Thumbnail accessibilityLabel={PHOTO_COPY.attached(1)} source={{ uri: photo.file_uri }} style={{ width: THUMB_SIZE, height: THUMB_SIZE, borderRadius: radius.md, backgroundColor: colors.muted }} />
              <Pressable
                accessibilityLabel={PHOTO_COPY.remove}
                accessibilityRole="button"
                disabled={disabled}
                onPress={() => remove(photo)}
                style={{ position: "absolute", top: 0, right: 0, minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.card }}
              >
                <Text style={{ color: colors.foreground, fontSize: fontSize.sm }}>✕</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
      <LoadingButton disabled={disabled} isLoading={isAdding} loadingText={PHOTO_COPY.adding} onPress={addFromLibrary} testID={TEST_IDS.addPhotoLibrary} variant="secondary">
        {PHOTO_COPY.library}
      </LoadingButton>
      <LoadingButton disabled={disabled} isLoading={isAdding} loadingText={PHOTO_COPY.adding} onPress={addFromCamera} testID={TEST_IDS.addPhotoCamera} variant="secondary">
        {PHOTO_COPY.camera}
      </LoadingButton>
    </View>
  );
}
