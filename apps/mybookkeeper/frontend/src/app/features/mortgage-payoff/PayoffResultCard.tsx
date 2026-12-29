import Card from "@/shared/components/ui/Card";
import PayoffResultBody, { type PayoffResultBodyProps } from "./PayoffResultBody";

export default function PayoffResultCard({ analysis, hasAmount }: PayoffResultBodyProps) {
  return (
    <Card className="p-4 sm:p-6">
      <div className="space-y-4" data-testid="payoff-result">
        <PayoffResultBody analysis={analysis} hasAmount={hasAmount} />
      </div>
    </Card>
  );
}
