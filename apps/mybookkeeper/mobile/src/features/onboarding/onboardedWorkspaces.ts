import { File, Paths } from "expo-file-system";
import { ONBOARDED_WORKSPACES_FILE } from "../../constants/onboarding";
import { signedInEmail } from "../../lib/signedInEmail";
import type { OnboardedWorkspacesFile } from "../../types/OnboardedWorkspacesFile";

function onboardedFile(): File {
  return new File(Paths.document, ONBOARDED_WORKSPACES_FILE);
}

/** The workspaces this person has seen answered on this phone. Someone else's list, or an unreadable file, is none. */
function readOnboardedWorkspaces(owner: string): string[] {
  try {
    const file = onboardedFile();
    if (!file.exists) return [];
    const saved = JSON.parse(file.textSync()) as OnboardedWorkspacesFile;
    if (saved.owner !== owner || !Array.isArray(saved.workspaceIds)) return [];
    return saved.workspaceIds.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export function isOnboardingRemembered(workspaceId: string): boolean {
  const owner = signedInEmail();
  return owner !== null && readOnboardedWorkspaces(owner).includes(workspaceId);
}

/** Best effort: one that can't be saved is checked again next launch, behind the skeleton. */
export function rememberOnboarding(workspaceId: string): void {
  const owner = signedInEmail();
  if (!owner) return;
  try {
    const known = readOnboardedWorkspaces(owner);
    if (known.includes(workspaceId)) return;
    const file = onboardedFile();
    if (!file.exists) file.create();
    const saved: OnboardedWorkspacesFile = { owner, workspaceIds: [...known, workspaceId] };
    file.writeSync(JSON.stringify(saved));
  } catch (error) {
    console.warn("Couldn't remember that the workspace is set up", error);
  }
}

export function clearOnboardedWorkspaces(): void {
  const file = onboardedFile();
  if (file.exists) file.delete();
}
