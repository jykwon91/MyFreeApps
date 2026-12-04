/** Drawing an icon whose file id is already known. Kept apart from `wowIcons.ts`, which loads the whole item icon map. */
import { WOW_ICON_BASE, WOW_ICON_BUILD } from "../../data/icons/wowIconConfig";
import { CLASS_DETAILS_FILE } from "../../data/classes/classDetails";
import type { WowClassId } from "../../data/classes";
import type { ClassDetailsFile } from "../../types/classes/classDetailsFile";
import type { WowIcon } from "../../types/icons/wowIcon";

/** An icon named by its file id (talents and talent trees); 0 = none, so the placeholder shows. */
export function fileIcon(fileDataId: number): WowIcon | null {
  if (fileDataId <= 0) return null;
  return { fileDataId, quality: null };
}

/** A class's in-game icon (ChrClasses), or null. */
export function classIcon(classId: WowClassId, details: ClassDetailsFile = CLASS_DETAILS_FILE): WowIcon | null {
  return fileIcon(details.classes[classId]?.icon ?? 0);
}

/** `/api/wow/icons/<build>/134829.webp`; `base` is where the app reaches the icons. */
export function iconUrl(fileDataId: number, build: string = WOW_ICON_BUILD, base: string = WOW_ICON_BASE): string {
  return `${base}/${build}/${fileDataId}.webp`;
}
