"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { crmRoleLabels, isAdministrator } from "@/features/auth/permissions";
import { changeManagedUser } from "./actions";
import type { ManagedUserSummary } from "./data";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "America/New_York",
});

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

function UserRow({ user, ownAccount, canManage, onFeedback }: {
  user: ManagedUserSummary;
  ownAccount: boolean;
  canManage: boolean;
  onFeedback: (feedback: Feedback | null) => void;
}) {
  const [pending, startTransition] = useTransition();
  const admin = isAdministrator(user.role);
  const canEdit = canManage && user.role !== "super_admin";
  const username = user.username?.trim() || user.email.split("@")[0];
  const editHref = `/users/${user.id}/edit`;

  function deleteUser() {
    onFeedback(null);
    startTransition(async () => {
      try {
        const { error } = await changeManagedUser(user.id, { action: "delete" });
        onFeedback({ message: error ?? "User deleted", error: Boolean(error) });
      } catch {
        onFeedback({ message: "Unable to delete this user. Try again.", error: true });
      }
    });
  }

  const identity = <><UserAvatar admin={admin} /><div><div>{user.display_name}</div>{username && <small>@{username}</small>}</div></>;

  return (
    <tr aria-busy={pending}>
      <td>
        {canEdit ? <Link className="users-identity" href={editHref}>{identity}</Link> : <div className="users-identity">{identity}</div>}
      </td>
      <td>{user.email}</td>
      <td>{crmRoleLabels[user.role]}</td>
      <td className="users-created">{dateFormat.format(user.created_at)}</td>
      <td className="users-actions">
        <div className="users-row-actions">
          {canEdit && <Link className="users-edit" href={editHref} aria-label={`Edit user ${user.display_name}`}>
            <ButtonIcon kind="edit" />Edit
          </Link>}
          {canEdit && !ownAccount && (
            <button
              type="button"
              className="users-delete"
              aria-label={`Delete user ${user.display_name}`}
              disabled={pending}
              onClick={() => {
                if (window.confirm(`Delete ${user.display_name}? They will lose access to the CRM.`)) deleteUser();
              }}
            >
              <ButtonIcon kind="delete" />Delete
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

export function UserManagementTable({ users, currentUserId, canManage }: { users: ManagedUserSummary[]; currentUserId: string; canManage: boolean }) {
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
              <th scope="col" className="users-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <UserRow key={user.id} user={user} ownAccount={user.id === currentUserId} canManage={canManage} onFeedback={setFeedback} />
            ))}
            {!users.length && <tr><td colSpan={5}>No users found.</td></tr>}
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
