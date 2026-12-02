import type { Metadata } from "next";

import { SignupForm } from "@/features/invitations/signup-form";

export const metadata: Metadata = {
  title: "Create Account | ACC CRM",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function SignupPage() {
  return <SignupForm />;
}
