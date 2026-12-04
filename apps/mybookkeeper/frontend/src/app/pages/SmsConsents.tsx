import { Link } from "react-router-dom";
import SectionHeader from "@/shared/components/ui/SectionHeader";
import SmsConsentsBody from "@/app/features/sms-consents/SmsConsentsBody";

/** Signed in, for the account that sends MyBookkeeper's texts: every text sign-up and STOP/START reply, newest first. */
export default function SmsConsents() {
  return (
    <div className="p-4 sm:p-8 space-y-6 max-w-3xl">
      <SectionHeader
        title="Text sign-ups"
        subtitle={
          <>
            Answers from the public{" "}
            <Link to="/sms-signup" className="text-primary hover:underline">text sign-up page</Link>{" "}
            and tenants' own sign-up links, and STOP or START replies, newest first. Each sign-up keeps the exact
            wording the person saw.
          </>
        }
      />
      <SmsConsentsBody />
    </div>
  );
}
