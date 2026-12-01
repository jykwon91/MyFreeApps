import { Link } from "react-router-dom";
import LegalFooter from "@/app/components/LegalFooter";
import SmsSignupForm from "@/app/features/sms-signup/SmsSignupForm";
import SmsSignupSuccess from "@/app/features/sms-signup/SmsSignupSuccess";
import { useSmsSignupForm } from "@/app/features/sms-signup/useSmsSignupForm";

/** Public: a tenant leaves their name and mobile number and chooses whether to get texts. */
export default function SmsSignup() {
  const controller = useSmsSignupForm();

  return (
    <div className="min-h-screen flex flex-col bg-muted">
      <div className="flex-1 flex items-start sm:items-center justify-center px-4 py-8">
        <div className="bg-card border rounded-lg p-5 sm:p-8 w-full max-w-md shadow-sm">
          <p className="text-sm font-medium text-muted-foreground">MyBookkeeper</p>
          <h1 className="text-2xl font-semibold mt-1">Rent reminders by text</h1>
          <p className="text-sm text-muted-foreground mt-2 mb-6">
            Your landlord uses MyBookkeeper to keep track of rent. Leave your name and mobile number
            here, and choose whether you'd like reminders by text.{" "}
            <Link to="/about" className="text-primary hover:underline">About MyBookkeeper</Link>
          </p>
          {controller.outcome ? (
            <SmsSignupSuccess outcome={controller.outcome} />
          ) : (
            <SmsSignupForm controller={controller} />
          )}
        </div>
      </div>
      <LegalFooter />
    </div>
  );
}
