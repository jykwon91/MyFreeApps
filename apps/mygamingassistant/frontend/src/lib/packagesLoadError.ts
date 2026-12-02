import { PACKAGES_LOAD_PARTS } from "@/constants/packagesLoadErrors";

type LoadPart = keyof typeof PACKAGES_LOAD_PARTS;

/** One message naming everything that failed, so the page shows a single Try again button. Null when nothing failed. */
export function packagesLoadError(failed: Record<LoadPart, boolean>): string | null {
  const names = (Object.keys(PACKAGES_LOAD_PARTS) as LoadPart[])
    .filter((part) => failed[part])
    .map((part) => PACKAGES_LOAD_PARTS[part]);
  if (names.length === 0) return null;
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
  return `Couldn't load ${list}.`;
}
