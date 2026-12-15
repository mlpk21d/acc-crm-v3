"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { crmRoleLabels, isAdministrator } from "@/features/auth/permissions";
import { changeManagedUser, generateManagedUserLink } from "./actions";
import type { ManagedUserSummary } from "./data";
import { usePresence } from "@/features/presence/presence-provider";
import { activityLabel, PresenceDot } from "@/features/presence/presence-ui";
import type { PresenceUser } from "@/features/presence/presence-provider";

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

function UserRow({ user, ownAccount, canManage, onFeedback, onGenerate, presence, canViewPresence }: {
  user: ManagedUserSummary;
  ownAccount: boolean;
  canManage: boolean;
  onFeedback: (feedback: Feedback | null) => void;
  onGenerate: (user: ManagedUserSummary) => void;
  presence?: PresenceUser;
  canViewPresence: boolean;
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

  const identity = <><UserAvatar admin={admin} /><div><div className="users-presence-name">{canViewPresence && presence && <PresenceDot status={presence.status} />}{user.display_name}</div>{username && <small>@{username}</small>}</div></>;

  return (
    <tr aria-busy={pending}>
      <td>
        {canEdit ? <Link className="users-identity" href={editHref}>{identity}</Link> : <div className="users-identity">{identity}</div>}
      </td>
      <td>{user.email}</td>
      <td>{crmRoleLabels[user.role]}</td>
      <td className="users-created">{dateFormat.format(user.created_at)}</td>
      <td><button type="button" className="users-generate-link" disabled={!canManage || pending || user.role === "super_admin"} title={user.role === "super_admin" ? "The Super Admin account is protected." : undefined} onClick={() => onGenerate(user)}><ButtonIcon kind="link" />Generate Link</button></td>
      {canViewPresence && <td className="users-last-active"><time title={presence?.lastActivityAt ? new Date(presence.lastActivityAt).toLocaleString() : "No recorded activity"}>{activityLabel(presence?.lastActivityAt ?? null)}</time></td>}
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

export function UserManagementTable({ users, currentUserId, canManage, canViewPresence }: { users: ManagedUserSummary[]; currentUserId: string; canManage: boolean; canViewPresence: boolean }) {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [linkModal, setLinkModal] = useState<{ name: string; link: string | null; loading: boolean } | null>(null);
  const [copied, setCopied] = useState(false);
  const { users: presenceUsers } = usePresence();
  const presenceById = new Map((canViewPresence ? presenceUsers : []).map((entry) => [entry.id, entry]));

  async function generateLink(user: ManagedUserSummary) {
    setCopied(false);
    setLinkModal({ name: user.display_name, link: null, loading: true });
    try {
      const result = await generateManagedUserLink(user.id);
      if (result.error || !result.link) {
        setLinkModal(null);
        setFeedback({ message: result.error || "Unable to create link.", error: true });
        return;
      }
      setLinkModal({ name: user.display_name, link: result.link, loading: false });
    } catch {
      setLinkModal(null);
      setFeedback({ message: "Unable to create link.", error: true });
    }
  }

  async function copyLink() {
    if (!linkModal?.link) return;
    try {
      await navigator.clipboard.writeText(linkModal.link);
      setCopied(true);
    } catch {
      setFeedback({ message: "Copy failed. Select and copy the link manually.", error: true });
    }
  }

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
              <th scope="col">One-Time Link</th>
              {canViewPresence && <th scope="col">Last Active</th>}
              <th scope="col" className="users-actions">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <UserRow key={user.id} user={user} ownAccount={user.id === currentUserId} canManage={canManage} onFeedback={setFeedback} onGenerate={generateLink} canViewPresence={canViewPresence} presence={presenceById.get(user.id)} />
            ))}
            {!users.length && <tr><td colSpan={canViewPresence ? 7 : 6}>No users found.</td></tr>}
          </tbody>
        </table>
      </div>
      {linkModal && (
        <div className="users-link-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !linkModal.loading) setLinkModal(null); }}>
          <section className="users-link-modal" role="dialog" aria-modal="true" aria-labelledby="users-link-title">
            <div className="users-link-title"><h2 id="users-link-title">One-Time Link</h2><button type="button" className="users-link-close" aria-label="Close link" disabled={linkModal.loading} onClick={() => setLinkModal(null)}><ButtonIcon kind="close" />Close</button></div>
            <p>Sign-in link for {linkModal.name}. Expires in 5 minutes and can only be used once.</p>
            {linkModal.loading ? <p role="status">Generating link…</p> : <><label htmlFor="users-onetime-link">Click the link to copy</label><input id="users-onetime-link" aria-label="Click to copy one-time link" className="users-link-input" type="text" value={linkModal.link || ""} readOnly onClick={copyLink} onFocus={(event) => event.currentTarget.select()} /><p className="users-link-note" role="status">{copied ? "Copied to clipboard." : "This link will not be displayed again after you close this window."}</p></>}
          </section>
        </div>
      )}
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
