import { useEffect, useState } from "react";
import type { CvCaptureRegion } from "@/types/desktop";
import type { CaptureSnapshotImage } from "./CaptureSnapshotImage";

/**
 * Crop the full screenshot to the minimap region. Renders to an off-screen
 * canvas + returns a data URL for use as `<img src>`. Returns null when no
 * snapshot has been captured yet.
 *
 * We use a 1x scaling pass — the source is already pixel-accurate, and
 * upscaling would blur the player-dot detection preview.
 */
export function useCroppedSnapshot(
  snapshot: CaptureSnapshotImage | null,
  region: CvCaptureRegion,
): string | null {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [prevSnapshot, setPrevSnapshot] = useState(snapshot);
  const [prevRegion, setPrevRegion] = useState(region);

  // Clear dataUrl immediately when snapshot/region becomes invalid.
  // Uses setState-during-render (React-idiomatic getDerivedStateFromProps equivalent).
  const regionChanged =
    prevRegion.x !== region.x ||
    prevRegion.y !== region.y ||
    prevRegion.width !== region.width ||
    prevRegion.height !== region.height;
  if (prevSnapshot !== snapshot || regionChanged) {
    setPrevSnapshot(snapshot);
    setPrevRegion(region);
    if (!snapshot || region.width <= 0 || region.height <= 0) {
      setDataUrl(null);
    }
  }

  useEffect(() => {
    if (!snapshot || region.width <= 0 || region.height <= 0) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      canvas.width = region.width;
      canvas.height = region.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        img,
        region.x,
        region.y,
        region.width,
        region.height,
        0,
        0,
        region.width,
        region.height,
      );
      try {
        setDataUrl(canvas.toDataURL("image/png"));
      } catch {
        setDataUrl(null);
      }
    };
    img.src = `data:image/png;base64,${snapshot.png_base64}`;
    return () => {
      cancelled = true;
    };
  }, [snapshot, region.x, region.y, region.width, region.height]);

  return dataUrl;
}
