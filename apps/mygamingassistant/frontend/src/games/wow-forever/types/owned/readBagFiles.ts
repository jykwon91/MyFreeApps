import type { ChangeEvent } from "react";

export interface ReadBagFiles {
  reading: boolean;
  error: string | null;
  /** The file input's onChange: reads each picked file in the browser and keeps the result on this device. */
  pickFiles: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
}
