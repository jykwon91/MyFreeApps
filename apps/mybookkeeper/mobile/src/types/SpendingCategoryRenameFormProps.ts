export interface SpendingCategoryRenameFormProps {
  initialName: string;
  isSaving: boolean;
  /** Resolves true when the name was saved or didn't need saving, so the form can close. */
  onSave: (name: string) => Promise<boolean>;
  onCancel: () => void;
}
