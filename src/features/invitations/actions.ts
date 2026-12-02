"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requirePermission } from "@/features/auth/session";
import { auth } from "@/lib/auth";
import { getDbPool } from "@/lib/db";
import { getServerEnv } from "@/lib/env";
import { issueInvitation, redeemInvitation, revokeInvitation, signupAccountExists } from "./data";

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
  const pool = getDbPool();
  const recipient = parsedEmail?.data ?? null;
  if (recipient && await signupAccountExists(pool, recipient)) {
    return { error: "That email is already assigned to an ACC CRM account or profile. Use a different email or have the existing user sign in." };
  }
  const invitation = await issueInvitation(pool, admin.id, recipient, days.data);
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
  try {
    const outcome = await redeemInvitation(getDbPool(), token, { email, firstName, lastName, password });
    if (outcome === "invalid_invitation") {
      return { error: "This invitation code is invalid, expired, revoked, or already used. Ask an administrator for a new link." };
    }
    if (outcome === "email_mismatch") {
      console.warn("[ACC CRM signup] Invitation email mismatch.");
      return { error: "Use the email address the invitation was issued to." };
    }
    if (outcome === "account_conflict") {
      // Keep the public response neutral to avoid confirming which emails are registered.
      console.warn("[ACC CRM signup] Existing authentication account or CRM profile conflicts with signup.");
      return { error: "We couldn’t complete signup. If you already have an ACC CRM account, sign in. Otherwise, ask an administrator for help." };
    }
  } catch (error) {
    // PostgreSQL error details can contain user input. Log only safe schema identifiers and code.
    const fields = error as { code?: unknown; table?: unknown; constraint?: unknown } | null;
    const diagnostic = Object.fromEntries(
      Object.entries({ code: fields?.code, table: fields?.table, constraint: fields?.constraint })
        .filter(([, value]) => typeof value === "string" && /^[a-zA-Z0-9_]{1,63}$/.test(value)),
    );
    console.error("[ACC CRM signup] Account creation failed.", diagnostic);
    return { error: "The CRM couldn’t create your account. Ask an administrator to check the server log." };
  }

  try {
    await auth.api.signInEmail({ headers: await headers(), body: { email, password } });
  } catch {
    redirect("/login");
  }
  redirect("/");
}
