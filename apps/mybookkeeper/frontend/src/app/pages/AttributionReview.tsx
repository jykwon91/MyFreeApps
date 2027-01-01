import SectionHeader from "@/shared/components/ui/SectionHeader";
import AttributionReviewPanel from "@/app/features/attribution/AttributionReviewPanel";
import PersonalTransferSenders from "@/app/features/personal-transfer/PersonalTransferSenders";

export default function AttributionReview() {
  return (
    <div className="p-4 sm:p-8 space-y-6">
      <SectionHeader
        title="Payment Review"
        subtitle="Confirm who sent each rent payment and link it to your tenants."
      />
      <AttributionReviewPanel />
      <PersonalTransferSenders />
    </div>
  );
}
