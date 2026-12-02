"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { managedModules, managedRoles } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { getDbPool } from "@/lib/db";
import { updateManagedUser, type UserChange } from "./data";

const changeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("role"), role: z.enum(managedRoles) }),
  z.object({ action: z.literal("permission"), module: z.enum(managedModules), enabled: z.boolean() }),
  z.object({ action: z.literal("delete") }),
]);

export async function changeManagedUser(id: string, change: UserChange) {
  const actor = await requirePermission("users:manage");
  const target = z.uuid().safeParse(id);
  const mutation = changeSchema.safeParse(change);
  if (!target.success || !mutation.success) return { error: "Invalid user update." };

  const result = await updateManagedUser(getDbPool(), actor.id, target.data, mutation.data);
  if (result === "self") return { error: "You cannot change your own account from User Management." };
  if (result === "forbidden") return { error: "Administrator access is required." };
  if (result === "missing") return { error: "This user is no longer in the list." };

  revalidatePath("/users");
  return { error: null };
}
