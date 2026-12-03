import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";

// Better Auth handles delivery failures internally. Track this request's result
// so the profile form only reports success when the provider accepted the email.
export const emailDelivery = new AsyncLocalStorage<{ sent: boolean }>();

export function profileEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.PROFILE_EMAIL_FROM?.trim());
}

export async function sendProfileEmail({ user, url }: { user: { email: string }; url: string }) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY?.trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.PROFILE_EMAIL_FROM?.trim(),
      to: [user.email],
      subject: "Confirm your ACC CRM email address",
      text: `Confirm your new ACC CRM email address using this link:\n\n${url}\n\nThis link expires in one hour.`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Profile email delivery failed (HTTP ${response.status}).`);
  const delivery = emailDelivery.getStore();
  if (delivery) delivery.sent = true;
}
