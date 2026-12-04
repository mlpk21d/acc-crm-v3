"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAPIError } from "better-auth/api";
import { z } from "zod";

import { auth } from "@/lib/auth";
import { getMyProfile, updateMyProfileEmail, updateMyProfileName } from "./data";

const profileInput = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  firstName: z.string().trim().max(150),
  lastName: z.string().trim().max(150),
  currentPassword: z.string().max(128),
  newPassword: z.union([z.literal(""), z.string().min(8).max(128)]),
});

export type ProfileFormState = { error: string };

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
    try {
      await auth.api.verifyPassword({ headers: requestHeaders, body: { password: currentPassword } });
    } catch (error) {
      return { error: isAPIError(error) && error.body?.code === "INVALID_PASSWORD"
        ? "The current password is incorrect." : "Unable to verify your current password. Sign in and try again." };
    }

    try {
      if (!await updateMyProfileEmail(profile.id, profile.email, email)) {
        return { error: "This email address is unavailable, or your profile changed. Reload and try again." };
      }
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "23505") {
        return { error: "This email address is unavailable." };
      }
      return { error: "Unable to save your email address. Try again." };
    }
  }

  if (newPassword) {
    try {
      await auth.api.changePassword({
        headers: requestHeaders, body: { currentPassword, newPassword, revokeOtherSessions: true },
      });
    } catch (error) {
      const message = isAPIError(error) && error.body?.code === "INVALID_PASSWORD"
        ? "The current password is incorrect." : "Unable to change your password. Sign in and try again.";
      return { error: changingEmail ? `Your email address was saved. ${message}` : message };
    }
  }

  if (firstName !== profile.firstName || lastName !== profile.lastName) {
    try {
      if (!await updateMyProfileName(profile.id, firstName, lastName)) throw new Error("Inactive profile");
    } catch {
      const saved = changingEmail && newPassword ? "Your email address and password were saved. "
        : changingEmail ? "Your email address was saved. "
        : newPassword ? "Your password was saved. " : "";
      return { error: `${saved}Unable to save your name. Try again.` };
    }
  }
  revalidatePath("/", "layout");
  redirect("/profile?saved=1");
}
