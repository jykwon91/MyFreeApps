import { FileUploadDropzone } from "@platform/ui";
import ScreenshotUploadPreview from "./ScreenshotUploadPreview";

interface StandScreenshotPanelProps {
  preview: string | null;
  uploading: boolean;
  progress: number;
  uploaded: boolean;
  onFilesSelected: (files: File[]) => void;
  onChange: () => void;
}

export default function StandScreenshotPanel({
  preview,
  uploading,
  progress,
  uploaded,
  onFilesSelected,
  onChange,
}: StandScreenshotPanelProps) {
  return (
    <div>
      <p className="text-sm font-medium mb-1.5">Stand screenshot *</p>
      {preview ? (
        <ScreenshotUploadPreview
          src={preview}
          alt="Stand preview"
          uploading={uploading}
          progress={progress}
          uploaded={uploaded}
          onChange={onChange}
        />
      ) : (
        <FileUploadDropzone
          accept="image/*"
          maxSizeBytes={10 * 1024 * 1024}
          label="Drop stand screenshot here"
          helperText="Max 10 MB — PNG/JPG"
          uploading={uploading}
          onFilesSelected={onFilesSelected}
        />
      )}
    </div>
  );
}
