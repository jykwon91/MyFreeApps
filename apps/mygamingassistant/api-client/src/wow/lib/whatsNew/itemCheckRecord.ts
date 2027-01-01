import itemsVerification from "../../data/verification/items.json";
import type { ItemCheck } from "../../types/whatsNew/itemCheck";

/** What the item facts were last checked against, from the committed verification record. Importing this loads that record, so a phone screen imports it lazily. */
export const ITEM_CHECK: ItemCheck = {
  apiBuild: itemsVerification.apiBuild,
  verifiedOn: itemsVerification.verifiedOn,
  fields: itemsVerification.fields,
  checked: itemsVerification.checked,
  notInApi: itemsVerification.missing.length,
  differ: Object.keys(itemsVerification.differs).length,
};
