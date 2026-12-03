"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAPIError } from "better-auth/api";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { emailDelivery, profileEmailConfigured } from "@/lib/auth-email";
import { getDbPool } from "@/lib/db";
import { getMyProfile, updateMyProfileName } from "./data";

const profileInput = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  firstName: z.string().trim().max(150),
  lastName: z.string().trim().max(150),
  currentPassword: z.string().max(128),
  newPassword: z.union([z.literal(""), z.string().min(8).max(128)]),
});

export type ProfileFormState = { error: string; emailSent?: boolean };

export async function saveMyProfile(_previous: ProfileFormState | null, form: FormData): Promise<ProfileFormState> {
  const profile = await getMyProfile();
  const parsed = profileInput.safeParse({
    email: form.get("email"),
    firstName: form.get("firstName"),
    lastName: form.get("lastName"),
    currentPassword: form.get("currentPassword") ?? "",
    newPassword: form.get("newPassword") ?? "",
  });
  if (!parsed.success) return { error: "Enter a valid email address and use 8–128 characters for a new password." };
  const { email, firstName, lastName, currentPassword, newPassword } = parsed.data;
  const changingEmail = email !== profile.email.toLowerCase();
  if ((changingEmail || newPassword) && !currentPassword) return { error: "Enter your current password to continue." };

  const requestHeaders = await headers();
  if (changingEmail) {
    if (!profileEmailConfigured()) return { error: "Email changes are unavailable until email delivery is configured." };
    try {
      await auth.api.verifyPassword({ headers: requestHeaders, body: { password: currentPassword } });
    } catch (error) {
      return { error: isAPIError(error) && error.body?.code === "INVALID_PASSWORD"
        ? "The current password is incorrect." : "Unable to verify your current password. Sign in and try again." };
    }

    const delivery = { sent: false };
    try {
      const existing = await getDbPool().query(
        "SELECT 1 FROM public.crm_users WHERE lower(email) = $1 AND id <> $2 AND deleted_at IS NULL",
        [email, profile.id],
      );
      if (existing.rowCount) return { error: "This email address is unavailable." };
      await emailDelivery.run(delivery, () => auth.api.changeEmail({
        headers: requestHeaders, body: { newEmail: email, callbackURL: "/profile?email=confirmed" },
      }));
    } catch {
      return { error: "Unable to send the email confirmation. Try again." };
    }
    if (!delivery.sent) return { error: "Unable to send the email confirmation. Check the address and try again." };
  }

  if (newPassword) {
    try {
      await auth.api.changePassword({
        headers: requestHeaders, body: { currentPassword, newPassword, revokeOtherSessions: true },
      });
    } catch (error) {
      return { emailSent: changingEmail, error: isAPIError(error) && error.body?.code === "INVALID_PASSWORD"
        ? "The current password is incorrect." : "Unable to change your password. Sign in and try again." };
    }
  }

  if (firstName !== profile.firstName || lastName !== profile.lastName) {
    try {
      if (!await updateMyProfileName(profile.id, firstName, lastName)) throw new Error("Inactive profile");
    } catch {
      return { emailSent: changingEmail, error: newPassword
        ? "Your password changed. The name update failed." : "Unable to save your name. Try again." };
    }
  }
  revalidatePath("/", "layout");
  redirect(changingEmail ? "/profile?email=requested" : "/profile?saved=1");
}
