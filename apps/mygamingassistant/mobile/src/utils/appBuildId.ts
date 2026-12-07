import * as Application from "expo-application";

/** Which installed build this is: a saved sheet is only trusted by the build that saved it. */
export function appBuildId(): string {
  return `${Application.nativeApplicationVersion ?? "none"}+${Application.nativeBuildVersion ?? "none"}`;
}
