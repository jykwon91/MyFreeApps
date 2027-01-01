import { Link } from "react-router-dom";
import { PLAID_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/plaidMessages";

const ACCOUNTS_PATH = "/financial-accounts";

/**
 * The iPhone app's bank return address (Plaid's redirect_uri for iOS) opened in Safari instead of the app:
 * the universal link didn't open it, so Link can't finish here. Says where to finish instead.
 */
export default function PlaidPhoneReturn() {
  return (
    <div className="flex items-center justify-center min-h-[60vh] px-4">
      <div className="text-center max-w-md">
        <h1 className="text-2xl font-semibold mb-3">{MSG.phoneReturnTitle}</h1>
        <p className="text-muted-foreground mb-6">{MSG.phoneReturnBody}</p>
        <Link
          to={ACCOUNTS_PATH}
          className="inline-flex items-center min-h-[44px] px-4 py-2 rounded-md bg-primary text-primary-foreground text-sm hover:bg-primary/90"
        >
          {MSG.phoneReturnLink}
        </Link>
      </div>
    </div>
  );
}
