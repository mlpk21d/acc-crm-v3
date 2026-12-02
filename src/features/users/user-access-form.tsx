"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { canAssignModule, crmRoleLabels, managedModuleLabels, managedModules, managedRoles, modulePermissionEnabled, type CrmRole, type ManagedModule } from "@/features/auth/permissions";
import { changeManagedUser } from "./actions";
import type { ManagedUser } from "./data";


export function UserAccessForm({ user, ownAccount }: { user: ManagedUser; ownAccount: boolean }) {
  const router = useRouter();
  const access = { role: user.role, moduleAccess: { ...user.module_permissions, contacts: user.perm_contacts, projects: user.perm_projects } };
  const [role, setRole] = useState(user.role);
  const [permissions, setPermissions] = useState(() => Object.fromEntries(
    managedModules.map((module) => [module, modulePermissionEnabled(access, module)]),
  ) as Record<ManagedModule, boolean>);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const roles: CrmRole[] = user.role === "manager" || user.role === "staff" ? [user.role, ...managedRoles] : [...managedRoles];

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ownAccount || pending) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await changeManagedUser(user.id, { action: "access", role, permissions });
        if (result.error) setError(result.error);
        else router.push("/users");
      } catch {
        setError("Unable to update this user. Try again.");
      }
    });
  }

  return (
    <form method="post" className="contact-form content-card users-access-form" onSubmit={save}>
      {ownAccount && <p className="users-access-help">Your own role and permissions can be changed by another administrator.</p>}
      <label>Role
        <select value={role} disabled={ownAccount || pending} onChange={(event) => {
          const selected = roles.find((candidate) => candidate === event.currentTarget.value);
          if (selected) setRole(selected);
        }}>
          {roles.map((option) => <option key={option} value={option}>{crmRoleLabels[option]}</option>)}
        </select>
      </label>
      <fieldset className="users-access-permissions" disabled={ownAccount || pending}>
        <legend>Permissions</legend>
        {role === "admin" && <p className="users-access-help">Admins always have access to User Management. Other permissions control section access.</p>}
        {role === "authenticated" && <p className="users-access-help">Settings and Roles are unavailable for Authenticated users.</p>}
        <div className="users-permissions">
          {managedModules.map((module) => {
            const assignable = canAssignModule(role, module);
            const enabled = assignable ? permissions[module] : role === "admin";

            return (
              <button className="users-permission" key={module} type="button" disabled={!assignable}
                aria-pressed={enabled}
                onClick={() => setPermissions((current) => ({ ...current, [module]: !current[module] }))}>
                <ButtonIcon kind={enabled ? "check" : "close"} />{managedModuleLabels[module]}
              </button>
            );
          })}
        </div>
      </fieldset>
      {error && <p className="contact-form-error" role="alert">{error}</p>}
      <div className="users-access-actions">
        <Link className="users-edit" href="/users"><ButtonIcon kind="close" />{ownAccount ? "Close" : "Cancel"}</Link>
        {!ownAccount && <button className="users-edit users-save" type="submit" disabled={pending}><ButtonIcon kind="save" />{pending ? "Saving…" : "Save Changes"}</button>}
      </div>
    </form>
  );
}
