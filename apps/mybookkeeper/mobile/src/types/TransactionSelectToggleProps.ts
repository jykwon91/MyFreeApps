export interface TransactionSelectToggleProps {
  isSelecting: boolean;
  isAllSelected: boolean;
  isSelectingAll: boolean;
  onSelectAll: () => void;
  onStart: () => void;
}
