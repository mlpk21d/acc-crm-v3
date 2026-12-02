"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requirePermission } from "@/features/auth/session";
import { auth } from "@/lib/auth";
import { getDbPool } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { issueInvitation, redeemInvitation, revokeInvitation } from "./data";

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
const expirySchema = z.coerce.number().int().min(1).max(365);
const signupSchema = z.object({
  token: z.string().trim().regex(/^[A-Za-z0-9_-]{43}$/),
  email: emailSchema,
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  password: z.string().min(8).max(128),
  confirmPassword: z.string().max(128),
}).refine((fields) => fields.password === fields.confirmPassword, {
  path: ["confirmPassword"], message: "Passwords do not match.",
});

export async function createSignupLink(form: FormData) {
  const admin = await requirePermission("settings:manage");
  const email = String(form.get("email") ?? "").trim();
  const parsedEmail = email ? emailSchema.safeParse(email) : null;
  if (parsedEmail && !parsedEmail.success) return { error: "Enter a valid email address or leave it blank." };
  const days = expirySchema.safeParse(form.get("days"));
  if (!days.success) return { error: "Choose a whole number between 1 and 365 days." };

  const url = new URL("/sign-up", getServerEnv().APP_URL);
  const invitation = await issueInvitation(getDbPool(), admin.id, parsedEmail?.data ?? null, days.data);
  if (!invitation) return { error: "Administrator access is required." };
  // Keep the invite secret out of request URLs and server access logs.
  url.hash = new URLSearchParams({ token: invitation.token }).toString();
  revalidatePath("/settings/invitations");
  return { invitation: { id: invitation.id, url: url.toString() } };
}

export async function revokeSignupLink(id: string) {
  const admin = await requirePermission("settings:manage");
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { error: "Invalid invitation." };
  const revoked = await revokeInvitation(getDbPool(), admin.id, parsed.data);
  revalidatePath("/settings/invitations");
  return { error: revoked ? null : "This invitation is no longer active." };
}

export async function completeSignup(form: FormData) {
  const parsed = signupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    const mismatch = parsed.error.issues.some((issue) => issue.message === "Passwords do not match.");
    return { error: mismatch ? "Passwords do not match." : "Check your details and invitation code, then try again." };
  }

  const { token, email, password, firstName, lastName } = parsed.data;
  const error = "Unable to create your account. Check the invitation and email or ask an administrator for a new link.";
  try {
    if (!await redeemInvitation(getDbPool(), token, { email, firstName, lastName, password })) return { error };
  } catch {
    return { error };
  }

  try {
    await auth.api.signInEmail({ headers: await headers(), body: { email, password } });
  } catch {
    redirect("/login");
  }
  redirect("/");
}
