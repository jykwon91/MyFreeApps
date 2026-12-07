import { SheetHeader, SheetModal, SheetScrollView, useTheme } from "@platform/mobile";
import { useState, type ReactNode } from "react";
import { Keyboard } from "react-native";
import { WOW_FOOTER_MESSAGES } from "../../../constants/wowFooter";
import SheetRow from "./SheetRow";

interface InfoSheetRowProps {
  /** The row's words, and the sheet's heading. */
  title: string;
  children: ReactNode;
}

/** A ruled row that opens a sheet of explanation under the same words. */
export default function InfoSheetRow({ title, children }: InfoSheetRowProps) {
  const { spacing } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <SheetRow label={title} onPress={() => {
          // Left up, a field's keyboard comes back over the screen when the sheet closes (Android).
          Keyboard.dismiss();
          setIsOpen(true);
        }} />
      <SheetModal isOpen={isOpen} onRequestClose={() => setIsOpen(false)}>
        <SheetHeader actions={[{ label: WOW_FOOTER_MESSAGES.close, onPress: () => setIsOpen(false) }]} title={title} />
        <SheetScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>{children}</SheetScrollView>
      </SheetModal>
    </>
  );
}
