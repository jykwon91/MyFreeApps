import { describe, expect, it } from "vitest";
import { WOW_ICON_API_PATH, WOW_ICON_BASE, WOW_ICON_BUILD } from "../wow/data/icons/wowIconConfig";
import { WOW_ICONS } from "../wow/data/icons/wowIconData";
import { classIcon, fileIcon, iconUrl } from "../wow/lib/icons/wowIconUrls";

describe("drawing one icon without the icon map", () => {
  it("knows the same client build as the map", () => {
    expect(WOW_ICON_BUILD).toBe(WOW_ICONS.build);
  });

  it("serves icons from the API path, which the website prefixes with /api", () => {
    expect(WOW_ICON_API_PATH).toBe("/wow/icons");
    expect(WOW_ICON_BASE).toBe("/api/wow/icons");
    expect(iconUrl(134829)).toBe(`/api/wow/icons/${WOW_ICON_BUILD}/134829.webp`);
  });

  it("names an icon by its file id, and shows the placeholder for 0", () => {
    expect(fileIcon(134829)).toEqual({ fileDataId: 134829, quality: null });
    expect(fileIcon(0)).toBeNull();
  });

  it("has an icon for a class", () => {
    expect(classIcon("warrior")?.fileDataId).toBeGreaterThan(0);
  });
});
