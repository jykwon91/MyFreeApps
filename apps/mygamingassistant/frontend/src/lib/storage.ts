/**
 * Storage upload helper — wraps XMLHttpRequest for presigned PUT uploads
 * so we can report progress.
 *
 * Unlike fetch, XHR's upload.onprogress fires during the body upload, which
 * lets us show a real % instead of an indeterminate spinner.
 */
export function uploadFileToPresignedUrl(
  presignedUrl: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(
          new Error(`Upload failed: HTTP ${xhr.status} — ${xhr.responseText}`),
        );
      }
    });

    xhr.addEventListener("error", () => {
      reject(new Error("Upload failed: network error"));
    });

    xhr.addEventListener("abort", () => {
      reject(new Error("Upload aborted"));
    });

    // Explicit async: a two-argument open() runs synchronously once the Discord Embedded
    // App SDK has patched XMLHttpRequest.open, freezing the Activity for the whole upload.
    xhr.open("PUT", presignedUrl, true);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.send(file);
  });
}
