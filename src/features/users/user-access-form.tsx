"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { canAssignModule, canChangeUserRole, canEditUserModule, crmRoleLabels, managedModuleLabels, managedModules, managedRoles, type CrmRole, type ManagedModule } from "@/features/auth/permissions";
import { changeManagedUser } from "./actions";

type UserAccessFormProps = {
  userId: string;
  initialRole: CrmRole;
  viewerRole: CrmRole;
  initialPermissions?: Record<ManagedModule, boolean>;
  ownAccount: boolean;
};

export function UserAccessForm({ userId, initialRole, viewerRole, initialPermissions, ownAccount }: UserAccessFormProps) {
  const router = useRouter();
  const [role, setRole] = useState(initialRole);
  const [permissions, setPermissions] = useState(initialPermissions);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const roles = [...new Set<CrmRole>([initialRole, ...managedRoles])]
    .filter((candidate) => canChangeUserRole(viewerRole, initialRole, candidate));
  const canSave = !ownAccount && (permissions !== undefined || roles.length > 1);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || pending) return;
    setError("");
    startTransition(async () => {
      try {
        const permissionChanges = permissions && Object.fromEntries(
          managedModules.filter((permissionModule) => canEditUserModule(viewerRole, role, permissionModule))
            .map((permissionModule) => [permissionModule, permissions[permissionModule]]),
        );
        const result = await changeManagedUser(userId, {
          action: "access", role, ...(permissionChanges && { permissions: permissionChanges }),
        });
        if (result.error) setError(result.error);
        else router.push("/users");
      } catch {
        setError("Unable to update this user. Try again.");
      }
    });
  }

  return (
    <form method="post" className="contact-form content-card users-access-form" onSubmit={save}>
      {ownAccount && <p className="users-access-help">Your account is read-only here.</p>}
      <label>Role
        <select value={role} disabled={ownAccount || pending || roles.length < 2} onChange={(event) => {
          const selected = roles.find((candidate) => candidate === event.currentTarget.value);
          if (!selected) return;
          setRole(selected);
          if (selected === "admin" && initialRole !== "admin") {
            setPermissions((current) => current && { ...current, permissions: true });
          }
        }}>
          {roles.map((option) => <option key={option} value={option}>{crmRoleLabels[option]}</option>)}
        </select>
      </label>
      {permissions && (
        <fieldset className="users-access-permissions" disabled={ownAccount || pending}>
          <legend>Permissions</legend>
          {role === "admin" && <p className="users-access-help">Admins always have access to User Management. Other permissions control section access.</p>}
          {role === "authenticated" && <p className="users-access-help">Roles, Permissions, and Settings are unavailable for Authenticated users.</p>}
          <div className="users-permissions">
            {managedModules.map((module) => {
              const assignable = canEditUserModule(viewerRole, role, module);
              const enabled = canAssignModule(role, module) ? permissions[module] : role === "admin";

              return (
                <button className="users-permission" key={module} type="button" disabled={!assignable}
                  aria-pressed={enabled}
                  onClick={() => setPermissions((current) => current && ({ ...current, [module]: !current[module] }))}>
                  <ButtonIcon kind={enabled ? "check" : "close"} />{managedModuleLabels[module]}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      {error && <p className="contact-form-error" role="alert">{error}</p>}
      <div className="users-access-actions">
        <Link className="users-edit" href="/users"><ButtonIcon kind="close" />{canSave ? "Cancel" : "Close"}</Link>
        {canSave && <button className="users-edit users-save" type="submit" disabled={pending}><ButtonIcon kind="save" />{pending ? "Saving…" : "Save Changes"}</button>}
      </div>
    </form>
  );
}
