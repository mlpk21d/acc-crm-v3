import { can, isAdministrator } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { listManagedUsers } from "@/features/users/data";
import { UserManagementTable } from "@/features/users/user-management-table";
import { getDbPool } from "@/lib/db";

export default async function UsersPage() {
  const user = await requirePermission("roles:read");
  const users = await listManagedUsers(getDbPool());

  return (
    <section className="users-page">
      <div className="page-heading">
        <div>
          <h1>User Management</h1>
          <p>Manage user accounts and roles</p>
        </div>
      </div>
      <UserManagementTable users={users} currentUserId={user.id} canManage={can(user, "users:manage")} canViewPresence={isAdministrator(user.role)} />
    </section>
  );
}
