import * as aiPermission from "../src/features/aiPermission/aiPermission";

/** Stands in for a saved yes, for tests of something that is gated but not of the gate. Undone by jest.restoreAllMocks. */
export function permitAi(): jest.SpyInstance {
  return jest.spyOn(aiPermission, "hasAiPermission").mockReturnValue(true);
}
