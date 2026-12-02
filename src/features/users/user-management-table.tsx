"use client";

import { useState, useTransition } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { managedModules, modulePermissionEnabled } from "@/features/auth/permissions";
import { changeManagedUser } from "./actions";
import type { ManagedUser, UserChange } from "./data";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "America/New_York",
});

const moduleLabels = { contacts: "Contacts", projects: "Projects" };
const successMessages = { role: "Role updated", permission: "Permissions updated", delete: "User deleted" };
type Feedback = { message: string; error: boolean };

function UserAvatar({ admin }: { admin: boolean }) {
  return (
    <span className="crm-avatar users-avatar" aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {admin
          ? <path d="M12 3 5 6v5c0 4.5 2.8 7.6 7 10 4.2-2.4 7-5.5 7-10V6l-7-3Zm-2.5 9 1.7 1.7 3.3-3.7" />
          : <><circle cx="12" cy="8" r="3" /><path d="M5 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2" /></>}
      </svg>
    </span>
  );
}

function UserRow({ user, ownAccount, onFeedback }: {
  user: ManagedUser;
  ownAccount: boolean;
  onFeedback: (feedback: Feedback | null) => void;
}) {
  const [pending, startTransition] = useTransition();
  const admin = user.role === "admin";
  const username = user.username?.trim() || user.email.split("@")[0];
  const access = { role: user.role, moduleAccess: { contacts: user.perm_contacts, projects: user.perm_projects } };

  function update(change: UserChange) {
    onFeedback(null);
    startTransition(async () => {
      try {
        const { error } = await changeManagedUser(user.id, change);
        onFeedback({ message: error ?? successMessages[change.action], error: Boolean(error) });
      } catch {
        onFeedback({ message: "Unable to update this user. Try again.", error: true });
      }
    });
  }

  return (
    <tr aria-busy={pending}>
      <td>
        <div className="users-identity">
          <UserAvatar admin={admin} />
          <div><div>{user.display_name}</div>{username && <small>@{username}</small>}</div>
        </div>
      </td>
      <td>{user.email}</td>
      <td>
        {ownAccount
          ? <span className="users-role-badge">admin</span>
          : (
            <select
              aria-label={`Role for ${user.display_name}`}
              className="users-role-select"
              disabled={pending}
              value={admin ? "admin" : "authenticated"}
              onChange={(event) => update({ action: "role", role: event.currentTarget.value === "admin" ? "admin" : "authenticated" })}
            >
              <option value="authenticated">Authenticated</option>
              <option value="admin">Admin</option>
            </select>
          )}
      </td>
      <td className="users-created">{dateFormat.format(user.created_at)}</td>
      <td>
        <div className="users-permissions">
          {managedModules.map((module) => {
            const enabled = modulePermissionEnabled(access, module);
            return (
              <button
                key={module}
                type="button"
                className="users-permission"
                aria-label={`${moduleLabels[module]} permission for ${user.display_name}`}
                aria-pressed={enabled}
                disabled={ownAccount || pending}
                onClick={() => update({ action: "permission", module, enabled: !enabled })}
              >
                <ButtonIcon kind={enabled ? "check" : "close"} />
                {moduleLabels[module]}
              </button>
            );
          })}
        </div>
      </td>
      <td className="users-actions">
        {!ownAccount && (
          <button
            type="button"
            className="users-delete"
            title="Delete user"
            aria-label={`Delete user ${user.display_name}`}
            disabled={pending}
            onClick={() => {
              if (window.confirm(`Delete ${user.display_name}? They will lose access to the CRM.`)) {
                update({ action: "delete" });
              }
            }}
          >
            <ButtonIcon kind="delete" />
          </button>
        )}
      </td>
    </tr>
  );
}

export function UserManagementTable({ users, currentUserId }: { users: ManagedUser[]; currentUserId: string }) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  return (
    <>
      <div className="content-card users-table-card">
        <table className="contact-table users-table" aria-label="CRM users">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Created</th>
              <th scope="col">Permissions</th>
              <th scope="col" className="users-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <UserRow key={user.id} user={user} ownAccount={user.id === currentUserId} onFeedback={setFeedback} />
            ))}
            {!users.length && <tr><td colSpan={6}>No users found.</td></tr>}
          </tbody>
        </table>
      </div>
      {feedback && (
        <div className="users-feedback" role={feedback.error ? "alert" : "status"}>
          <ButtonIcon kind={feedback.error ? "close" : "check"} />
          {feedback.message}
          <button type="button" className="users-dismiss" aria-label="Dismiss notification" onClick={() => setFeedback(null)}>
            <ButtonIcon kind="close" />
          </button>
        </div>
      )}
    </>
  );
}
