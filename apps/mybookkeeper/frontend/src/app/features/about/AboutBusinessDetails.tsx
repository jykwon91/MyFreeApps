import { Link } from "react-router-dom";
import { ABOUT_BUSINESS_DETAILS } from "./about-business-details";

export default function AboutBusinessDetails() {
  return (
    <section id="business-details">
      <h2 className="text-xl font-semibold mb-3">Business details</h2>
      <dl className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-x-4 gap-y-2">
        {ABOUT_BUSINESS_DETAILS.map((detail) => (
          <div key={detail.label} className="contents">
            <dt className="font-medium">{detail.label}</dt>
            <dd className="text-muted-foreground mb-2 sm:mb-0">
              {detail.href ? (
                <a href={detail.href} className="text-primary hover:underline">{detail.value}</a>
              ) : (
                detail.value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4">
        How we handle your information is in the{" "}
        <Link to="/privacy" className="text-primary hover:underline">Privacy Policy</Link>, and the
        rules for using MyBookkeeper are in the{" "}
        <Link to="/terms" className="text-primary hover:underline">Terms of Service</Link>.
      </p>
    </section>
  );
}
