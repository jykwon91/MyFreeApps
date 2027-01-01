import { describe, expect, it } from "vitest";
import type { SignedLeaseAttachment } from "../types/lease/signed-lease-attachment";
import { leaseDocuments } from "../utils/leaseDocuments";
import { rentReceipts } from "../utils/rentReceipts";

function aFile(id: string, kind: SignedLeaseAttachment["kind"]): SignedLeaseAttachment {
  return {
    id, lease_id: "l1", filename: `${id}.pdf`, storage_key: "k", content_type: "application/pdf", size_bytes: 10, kind,
    uploaded_by_user_id: "u1", uploaded_at: "2026-02-01T12:00:00Z", presigned_url: null, is_available: true, is_locked: false,
  };
}

describe("leaseDocuments", () => {
  const files = [aFile("signed", "signed_lease"), aFile("receipt", "rent_receipt"), aFile("notice", "notice")];

  it("keeps every file but the rent receipts, in the server's order", () => {
    expect(leaseDocuments(files).map((file) => file.id)).toEqual(["signed", "notice"]);
  });

  it("and the receipts are exactly what it leaves out, so no file is in both lists or neither", () => {
    expect([...leaseDocuments(files), ...rentReceipts(files)].map((file) => file.id).sort()).toEqual(files.map((file) => file.id).sort());
  });

  it("is empty before the lease has loaded", () => {
    expect(leaseDocuments(undefined)).toEqual([]);
  });
});
