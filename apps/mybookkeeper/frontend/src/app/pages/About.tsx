import { Link } from "react-router-dom";
import LegalFooter from "@/app/components/LegalFooter";
import AboutBusinessDetails from "@/app/features/about/AboutBusinessDetails";
import SmsConsentDisclosure from "@/app/features/sms-signup/SmsConsentDisclosure";

/** Public product page: what MyBookkeeper is, how its texts work, and who runs it. */
export default function About() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <div className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-12">
        <h1 className="text-3xl font-bold mb-2">About MyBookkeeper</h1>
        <p className="text-muted-foreground mb-10">Bookkeeping for people who rent out property.</p>

        <div className="space-y-10 text-sm leading-relaxed">
          <section id="what-it-does">
            <h2 className="text-xl font-semibold mb-3">What it does</h2>
            <p>
              MyBookkeeper is a bookkeeping app for rental property owners, on the website and on
              iPhone and Android. Landlords use it to:
            </p>
            <ul className="list-disc list-inside space-y-1 ml-2 mt-2">
              <li>track rental income and expenses for each property</li>
              <li>pull amounts out of receipts, invoices and billing emails automatically</li>
              <li>handle rental inquiries, applicants, leases and tenants</li>
              <li>keep a rent ledger and remind tenants when rent is due</li>
            </ul>
          </section>

          <section id="text-messages">
            <h2 className="text-xl font-semibold mb-3">Text messages</h2>
            <p className="mb-3">
              Landlords can send their own tenants rent reminders by text, from MyBookkeeper's
              toll-free number. Tenants choose whether to get them on the{" "}
              <Link to="/sms-signup" className="text-primary hover:underline">text sign-up page</Link>.
            </p>
            <SmsConsentDisclosure />
          </section>

          <AboutBusinessDetails />

          <section id="get-started">
            <h2 className="text-xl font-semibold mb-3">Get started</h2>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/register"
                className="inline-flex min-h-[44px] items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
              >
                Create an account
              </Link>
              <Link
                to="/login"
                className="inline-flex min-h-[44px] items-center rounded-md border px-4 text-sm font-medium hover:bg-muted"
              >
                Sign in
              </Link>
            </div>
          </section>
        </div>
      </div>
      <LegalFooter />
    </div>
  );
}
