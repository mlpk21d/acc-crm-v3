import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { ButtonIcon } from "@/components/button-icon";
import { can, managedModules, modulePermissionEnabled, type ManagedModule } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { getManagedUser } from "@/features/users/data";
import { UserAccessForm } from "@/features/users/user-access-form";
import { getDbPool } from "@/lib/db";

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePermission("users:manage");
  const target = z.uuid().safeParse((await params).id);
  if (!target.success) notFound();
  const user = await getManagedUser(getDbPool(), target.data);
  if (!user) notFound();
  if (user.role === "super_admin") redirect("/forbidden");

  const targetAccess = {
    role: user.role,
    moduleAccess: { ...user.module_permissions, contacts: user.perm_contacts, projects: user.perm_projects },
  };
  const initialPermissions = can(admin, "permissions:manage")
    ? Object.fromEntries(managedModules.map((permissionModule) => [
      permissionModule, modulePermissionEnabled(targetAccess, permissionModule),
    ])) as Record<ManagedModule, boolean>
    : undefined;

  return (
    <section>
      <div className="page-heading contact-edit-heading">
        <div>
          <Link href="/users" className="contact-edit-back"><ButtonIcon kind="arrow-left" />Back</Link>
          <h1>Edit User</h1>
          <p>{user.display_name} · {user.email}</p>
        </div>
      </div>
      <UserAccessForm
        userId={user.id}
        initialRole={user.role}
        viewerRole={admin.role}
        initialPermissions={initialPermissions}
        ownAccount={user.id === admin.id}
      />
    </section>
  );
}
