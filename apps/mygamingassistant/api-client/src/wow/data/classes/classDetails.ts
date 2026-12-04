import classDetailsRaw from "./classDetails.json";
import type { ClassDetailsFile } from "../../types/classes/classDetailsFile";

/** `classDetails.json`, typed: the JSON import reads `classes` as a plain record, and the generator writes every class. */
export const CLASS_DETAILS_FILE = classDetailsRaw as unknown as ClassDetailsFile;
