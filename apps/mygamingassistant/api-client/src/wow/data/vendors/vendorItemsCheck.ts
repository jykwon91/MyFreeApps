import manifest from "../verification/vendorItems.json";
import { summarizeVerification } from "../../lib/verification/summarizeVerification";

/** How the vendor prices and reputation needs compare with Blizzard's item API. */
export const VENDOR_ITEMS_CHECK = summarizeVerification(manifest);
