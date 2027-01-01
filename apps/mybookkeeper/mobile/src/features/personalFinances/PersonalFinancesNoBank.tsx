import { PERSONAL_FINANCES_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/personalFinancesMessages";
import { EmptyState } from "@platform/mobile";
import { router } from "expo-router";
import { PERSONAL_FINANCES_ROUTES } from "../../constants/personalFinances";

/** With no bank connected there is nothing this page can count yet; the way forward is the accounts screen in the app. */
export default function PersonalFinancesNoBank() {
  return (
    <EmptyState
      action={{ label: MSG.noBankAction, onPress: () => router.push(PERSONAL_FINANCES_ROUTES.financialAccounts) }}
      body={MSG.noBankBody}
      heading={MSG.noBankTitle}
    />
  );
}
