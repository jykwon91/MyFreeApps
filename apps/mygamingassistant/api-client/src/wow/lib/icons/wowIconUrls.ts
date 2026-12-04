/** Drawing an icon whose file id is already known. Kept apart from `wowIcons.ts`, which loads the whole item icon map. */
import { WOW_ICON_BASE, WOW_ICON_BUILD } from "../../data/icons/wowIconConfig";
import classDetailsRaw from "../../data/classes/classDetails.json";
import type { WowClassId } from "../../data/classes";
import type { ClassDetailsFile } from "../../types/classes/classDetailsFile";
import type { WowIcon } from "../../types/icons/wowIcon";

// The JSON import types `classes` as a plain record; the generator writes every class.
const CLASS_DETAILS = classDetailsRaw as unknown as ClassDetailsFile;

/** An icon named by its file id (talents and talent trees); 0 = none, so the placeholder shows. */
export function fileIcon(fileDataId: number): WowIcon | null {
  if (fileDataId <= 0) return null;
  return { fileDataId, quality: null };
}

/** A class's in-game icon (ChrClasses), or null. */
export function classIcon(classId: WowClassId, details: ClassDetailsFile = CLASS_DETAILS): WowIcon | null {
  return fileIcon(details.classes[classId]?.icon ?? 0);
}

/** `/api/wow/icons/<build>/134829.webp`. */
export function iconUrl(fileDataId: number, build: string = WOW_ICON_BUILD): string {
  return `${WOW_ICON_BASE}/${build}/${fileDataId}.webp`;
}
