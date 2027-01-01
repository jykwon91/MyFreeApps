export interface ScreenshotUploadState {
  preview: string | null;
  progress: number;
  uploading: boolean;
  key: string | null;
  uploaded: boolean;
  onFilesSelected: (files: File[]) => Promise<void>;
  reset: () => void;
}
