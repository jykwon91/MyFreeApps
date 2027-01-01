import { ForgotPasswordPage } from "@platform/ui";
import { Lock } from "lucide-react";
import { forgotPassword } from "@/lib/auth";

export default function ForgotPassword() {
  return (
    <ForgotPasswordPage
      onRequestReset={forgotPassword}
      icon={<Lock className="size-6 text-primary" />}
    />
  );
}
