import { FileUploadDropzone } from "@platform/ui";
import ScreenshotUploadPreview from "./ScreenshotUploadPreview";

interface AimScreenshotPanelProps {
  preview: string | null;
  previewRef: React.RefObject<HTMLDivElement | null>;
  uploading: boolean;
  progress: number;
  uploaded: boolean;
  anchor: { x: number; y: number } | null;
  onFilesSelected: (files: File[]) => void;
  onPreviewClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  onChange: () => void;
}

export default function AimScreenshotPanel({
  preview,
  previewRef,
  uploading,
  progress,
  uploaded,
  anchor,
  onFilesSelected,
  onPreviewClick,
  onChange,
}: AimScreenshotPanelProps) {
  return (
    <div>
      <p className="text-sm font-medium mb-1.5">Aim screenshot *</p>
      {preview ? (
        <ScreenshotUploadPreview
          src={preview}
          alt="Aim preview"
          uploading={uploading}
          progress={progress}
          uploaded={uploaded}
          onChange={onChange}
          containerRef={previewRef}
          onClick={onPreviewClick}
          title="Click to set aim anchor point"
          className="cursor-crosshair"
        >
          {anchor && (
            <div
              style={{
                position: "absolute",
                left: `calc(${anchor.x * 100}% - 6px)`,
                top: `calc(${anchor.y * 100}% - 6px)`,
                width: 12,
                height: 12,
                borderRadius: "50%",
                border: "2px solid rgba(239, 68, 68, 0.9)",
                background: "rgba(239, 68, 68, 0.3)",
                boxShadow: "0 0 0 1px rgba(0,0,0,0.5)",
                pointerEvents: "none",
              }}
            />
          )}
        </ScreenshotUploadPreview>
      ) : (
        <FileUploadDropzone
          accept="image/*"
          maxSizeBytes={10 * 1024 * 1024}
          label="Drop aim screenshot here"
          helperText="Then click to set aim anchor point"
          uploading={uploading}
          onFilesSelected={onFilesSelected}
        />
      )}
      {preview && !uploading && (
        <p className="text-xs text-muted-foreground mt-1">
          {anchor
            ? `Anchor set at ${Math.round(anchor.x * 100)}%, ${Math.round(anchor.y * 100)}%`
            : "Click the image to set the aim anchor point"}
        </p>
      )}
    </div>
  );
}
