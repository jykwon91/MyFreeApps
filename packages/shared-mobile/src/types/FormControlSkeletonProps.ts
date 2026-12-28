import type { FormSkeletonFieldSpec } from "./FormSkeletonFieldSpec";

export type FormControlSkeletonProps = Pick<FormSkeletonFieldSpec, "control" | "label" | "value" | "hint">;
