import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import LegalFooter from "@/app/components/LegalFooter";

export interface SmsSignupShellProps {
  intro: string;
  children: ReactNode;
}

/** The public text sign-up pages' frame: the heading, a line about MyBookkeeper, and the legal footer. */
export default function SmsSignupShell({ intro, children }: SmsSignupShellProps) {
  return (
    <div className="min-h-screen flex flex-col bg-muted">
      <div className="flex-1 flex items-start sm:items-center justify-center px-4 py-8">
        <div className="bg-card border rounded-lg p-5 sm:p-8 w-full max-w-md shadow-sm">
          <p className="text-sm font-medium text-muted-foreground">MyBookkeeper</p>
          <h1 className="text-2xl font-semibold mt-1">Rent reminders by text</h1>
          <p className="text-sm text-muted-foreground mt-2 mb-6">
            {intro}{" "}
            <Link to="/about" className="text-primary hover:underline">About MyBookkeeper</Link>
          </p>
          {children}
        </div>
      </div>
      <LegalFooter />
    </div>
  );
}
