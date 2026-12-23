import type { ReactNode, Ref } from "react";

interface ScreenshotUploadPreviewProps {
  src: string;
  alt: string;
  uploading: boolean;
  progress: number;
  uploaded: boolean;
  onChange: () => void;
  containerRef?: Ref<HTMLDivElement>;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  title?: string;
  className?: string;
  /** Extra overlays rendered above the image (e.g. the aim anchor marker). */
  children?: ReactNode;
}

export default function ScreenshotUploadPreview({
  src,
  alt,
  uploading,
  progress,
  uploaded,
  onChange,
  containerRef,
  onClick,
  title,
  className,
  children,
}: ScreenshotUploadPreviewProps) {
  return (
    <div
      ref={containerRef}
      onClick={onClick}
      title={title}
      className={`relative rounded-md overflow-hidden border aspect-video bg-muted/20${className ? ` ${className}` : ""}`}
    >
      <img src={src} alt={alt} className="w-full h-full object-cover" />
      {uploading && (
        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
          <div className="text-xs text-white">
            {progress < 100 ? `${progress}%` : "Processing…"}
          </div>
        </div>
      )}
      {uploaded && !uploading && (
        <div className="absolute top-1.5 right-1.5 bg-green-500/90 text-white text-xs px-1.5 py-0.5 rounded">
          Uploaded
        </div>
      )}
      {children}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onChange();
        }}
        className="absolute top-1.5 left-1.5 bg-black/60 text-white text-xs px-1.5 py-0.5 rounded hover:bg-black/80"
      >
        Change
      </button>
    </div>
  );
}
