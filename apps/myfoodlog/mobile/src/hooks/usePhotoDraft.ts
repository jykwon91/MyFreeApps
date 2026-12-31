import { MAX_PHOTOS_PER_VISIT } from "@myfoodlog/api-client/constants/limits";
import { useToast } from "@platform/mobile";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { PHOTO_COPY } from "../constants/logVisit";
import { PICKER_KEEPS_METADATA } from "../constants/photos";
import type { DraftPhoto } from "../types/DraftPhoto";
import { newClientId } from "../utils/newClientId";
import { holdPhoto, releaseHeldPhoto } from "../utils/photoFiles";

interface PhotoDraftOptions {
  photos: readonly DraftPhoto[];
  onAdded: (photo: DraftPhoto) => void;
  onRemoved: (clientId: string) => void;
}

/**
 * Photos for the visit being logged. Each is re-encoded on the phone (a JPEG with no metadata) and moved into the app's
 * documents folder as it is picked, so what waits to be sent is never the picker's copy, and a removed one is deleted at once.
 */
export function usePhotoDraft({ photos, onAdded, onRemoved }: PhotoDraftOptions) {
  const { showToast } = useToast();
  const [isAdding, setIsAdding] = useState(false);
  const room = MAX_PHOTOS_PER_VISIT - photos.length;

  async function keep(assets: readonly ImagePicker.ImagePickerAsset[], takenAt: string | null): Promise<void> {
    for (const asset of assets) {
      const clientId = newClientId();
      try {
        onAdded({ client_id: clientId, file_uri: await holdPhoto(asset.uri, clientId), taken_at: takenAt });
      } catch {
        showToast(PHOTO_COPY.libraryFailed, "error");
      }
    }
  }

  async function addFromLibrary(): Promise<void> {
    if (room <= 0) return showToast(PHOTO_COPY.limit, "error");
    setIsAdding(true);
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        exif: PICKER_KEEPS_METADATA,
        allowsMultipleSelection: true,
        selectionLimit: room,
      });
      if (!picked.canceled) await keep(picked.assets, null);
    } finally {
      setIsAdding(false);
    }
  }

  async function addFromCamera(): Promise<void> {
    if (room <= 0) return showToast(PHOTO_COPY.limit, "error");
    setIsAdding(true);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return showToast(PHOTO_COPY.cameraDenied, "error");
      const taken = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], exif: PICKER_KEEPS_METADATA });
      if (!taken.canceled) await keep(taken.assets, new Date().toISOString());
    } finally {
      setIsAdding(false);
    }
  }

  function remove(photo: DraftPhoto): void {
    releaseHeldPhoto(photo.file_uri);
    onRemoved(photo.client_id);
  }

  return { isAdding, addFromLibrary, addFromCamera, remove };
}
