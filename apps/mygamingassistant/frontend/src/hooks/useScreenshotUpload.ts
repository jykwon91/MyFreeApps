import { useCallback, useEffect, useMemo, useState } from "react";
import { showError } from "@platform/ui";
import { uploadFileToPresignedUrl } from "@/lib/storage";
import type { ScreenshotUploadState } from "@/types/lineup/screenshotUploadState";
import type { ScreenshotUploadTarget } from "@/types/lineup/screenshotUploadTarget";

/**
 * State for one screenshot slot (stand or aim): selected file, its object-URL
 * preview, XHR progress, uploading flag and the uploaded object key.
 *
 * `resolveTarget` supplies the presigned PUT URL + object key for this slot;
 * a rejection there (or from the PUT) clears the selection.
 */
export function useScreenshotUpload(
  resolveTarget: () => Promise<ScreenshotUploadTarget>,
): ScreenshotUploadState {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [key, setKey] = useState<string | null>(null);

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const onFilesSelected = useCallback(
    async (files: File[]) => {
      const selected = files[0];
      if (!selected) return;
      setFile(selected);
      try {
        const target = await resolveTarget();
        setUploading(true);
        setProgress(0);
        try {
          await uploadFileToPresignedUrl(target.url, selected, setProgress);
          setKey(target.key);
        } catch (err) {
          showError("Screenshot upload failed. Please try again.");
          throw err;
        } finally {
          setUploading(false);
        }
      } catch {
        setFile(null);
      }
    },
    [resolveTarget],
  );

  const reset = useCallback(() => {
    setFile(null);
    setKey(null);
  }, []);

  return { preview, progress, uploading, key, uploaded: key !== null, onFilesSelected, reset };
}
