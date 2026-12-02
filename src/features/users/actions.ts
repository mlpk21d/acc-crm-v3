"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { editableRoles, managedModules, type ManagedModule } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { getDbPool } from "@/lib/db";
import { updateManagedUser, type UserChange } from "./data";

const changeSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("access"),
    role: z.enum(editableRoles),
    permissions: z.partialRecord(z.enum(managedModules as [ManagedModule, ...ManagedModule[]]), z.boolean()).optional(),
  }),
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
  if (result === "protected") return { error: "The Super Admin account is protected." };
  if (result === "missing") return { error: "This user is no longer in the list." };

  if (result === "permissions_forbidden") return { error: "You do not have access to change permissions." };
  if (result === "invalid_role") return { error: "You cannot make this role change." };

  revalidatePath("/users");
  revalidatePath(`/users/${target.data}/edit`);
  return { error: null };
}
