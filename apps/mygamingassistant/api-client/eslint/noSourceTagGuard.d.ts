import type { Linter } from "eslint";

export function noSourceTagGuard(allowedFiles?: string[]): Linter.Config[];
export const NO_SOURCE_ALLOWED_FILES: string[];
