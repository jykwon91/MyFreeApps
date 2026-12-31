import * as aiPermission from "../src/features/aiPermission/aiPermission";

/**
 * Stands in for a saved yes, for tests of something that is gated but not of the gate. Undone by
 * jest.restoreAllMocks. `.mockReturnValue(false)` on the result turns it into a no.
 */
export function permitAi(): jest.SpyInstance {
  const has = jest.spyOn(aiPermission, "hasAiPermission").mockReturnValue(true);
  jest.spyOn(aiPermission, "aiPermissionState").mockImplementation(() => (aiPermission.hasAiPermission() ? "allowed" : "none"));
  return has;
}
