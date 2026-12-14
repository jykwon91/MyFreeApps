import { DISCOVER_PEOPLE_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/discoverPeopleMessages";
import { useListCompanyPeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import { KeyboardAwareScroll, SheetHeader, SheetModal, ToastProvider, useTheme } from "@platform/mobile";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { DiscoverPeopleSheetProps } from "../../types/DiscoverPeopleSheetProps";
import FindOnLinkedInSection from "../linkedin/FindOnLinkedInSection";
import PeopleSection from "../people/PeopleSection";

/** A posting's company: the people saved there and the searches for finding more. */
export default function DiscoverPeopleSheet({ target, onClose }: DiscoverPeopleSheetProps) {
  const { spacing } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { companyId, companyName, roleTitle } = target;
  const people = useListCompanyPeopleQuery(companyId);
  return (
    <SheetModal isOpen onRequestClose={onClose} testID="discover-people-sheet">
      {/* The app's toast is drawn under an open sheet, so the sheet holds its own. */}
      <ToastProvider bottomOffset={bottom + spacing.md}>
        <SheetHeader actions={[{ label: MESSAGES.close, onPress: onClose }]} title={MESSAGES.title(companyName)} />
        <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }} keyboardShouldPersistTaps="handled">
          <PeopleSection
            companyId={companyId}
            companyName={companyName}
            isError={people.isError && !people.isFetching}
            onRetry={async () => {
              await people.refetch();
            }}
            people={people.currentData?.items}
          />
          <FindOnLinkedInSection companyName={companyName} roleTitle={roleTitle} />
        </KeyboardAwareScroll>
      </ToastProvider>
    </SheetModal>
  );
}
