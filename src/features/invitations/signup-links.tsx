"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";

import { ButtonIcon } from "@/components/button-icon";

import { createSignupLink, revokeSignupLink } from "./actions";
import type { Invitation } from "./data";

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "America/New_York" });

export function SignupLinks({ invitations }: { invitations: Invitation[] }) {
  const [issued, setIssued] = useState<{ id: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [target, setTarget] = useState<Invitation | null>(null);
  const [pending, startTransition] = useTransition();
  const createDialog = useRef<HTMLDialogElement>(null);
  const revokeDialog = useRef<HTMLDialogElement>(null);
  const createForm = useRef<HTMLFormElement>(null);
  const active = invitations.filter((invitation) => invitation.active);
  const inactive = invitations.filter((invitation) => !invitation.active);

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await createSignupLink(form);
        if (result.error) { setError(result.error); return; }
        setIssued(result.invitation ?? null);
        setCopied(false);
        createDialog.current?.close();
      } catch {
        setError("Could not create an invitation link.");
      }
    });
  }

  function revoke() {
    if (!target) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await revokeSignupLink(target.id);
        if (result.error) { setError(result.error); return; }
        if (issued?.id === target.id) setIssued(null);
        setNotice("Invitation revoked");
        revokeDialog.current?.close();
      } catch {
        setError("Could not revoke this invitation.");
      }
    });
  }

  async function copy() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.url);
      setCopied(true);
    } catch {
      setNotice("Select and copy the invitation link.");
    }
  }

  return (
    <div className="signup-links">
      <div className="signup-links-toolbar">
        <p>Create one-time invitation links for new users</p>
        <button type="button" className="signup-link-button primary" onClick={() => {
          setError("");
          setNotice("");
          createForm.current?.reset();
          createDialog.current?.showModal();
        }}>
          <ButtonIcon kind="add" />Create Link
        </button>
      </div>
      {notice && <p className="signup-links-notice" role="status">{notice}</p>}
      {issued && (
        <div className="signup-link-created">
          <ButtonIcon kind="check" />
          <div>
            <strong>Invitation link created!</strong>
            <p>Copy this link and send it to the new user. This is the only time the full link will be shown.</p>
            <div className="signup-link-copy-row">
              <input aria-label="Invitation link" readOnly value={issued.url} onFocus={(event) => event.currentTarget.select()} />
              <button type="button" className="signup-link-button" onClick={copy}>
                <ButtonIcon kind={copied ? "check" : "copy"} />{copied ? "Copied" : "Copy"}
              </button>
            </div>
            <button type="button" className="signup-link-button" onClick={() => setIssued(null)}>
              <ButtonIcon kind="close" />Dismiss
            </button>
          </div>
        </div>
      )}
      <section className="signup-link-group">
        <h2>Active Links ({active.length})</h2>
        {active.length === 0 ? (
          <div className="content-card signup-links-empty">
            <span><ButtonIcon kind="inbox" /></span>
            <h3>No active links</h3>
            <p>Create a new signup link to invite a user.</p>
          </div>
        ) : active.map((invite) => (
          <div className="signup-link-card" key={invite.id}>
            <span className="signup-link-icon active"><ButtonIcon kind="link" /></span>
            <div className="signup-link-details">
              <p>{invite.email ?? "Any email"}</p>
              <small>Created {dateFormat.format(invite.created_at)} by {invite.created_by_name} · Expires {dateFormat.format(invite.expires_at)}</small>
            </div>
            <button type="button" className="signup-link-button danger-outline" aria-label="Revoke invitation" title="Revoke" onClick={() => {
              setTarget(invite);
              setError("");
              revokeDialog.current?.showModal();
            }}>
              <ButtonIcon kind="delete" />
            </button>
          </div>
        ))}
      </section>
      {inactive.length > 0 && (
        <section className="signup-link-group">
          <h2>Inactive Links ({inactive.length})</h2>
          {inactive.map((invite) => (
            <div className="signup-link-card inactive" key={invite.id}>
              <span className="signup-link-icon"><ButtonIcon kind={invite.used_at ? "check" : invite.revoked_at ? "close" : "clock"} /></span>
              <div className="signup-link-details">
                <p>{invite.email ?? "Any email"}</p>
                <small>{invite.used_at ? `Used ${dateFormat.format(invite.used_at)}` : invite.revoked_at ? "Revoked" : `Expired ${dateFormat.format(invite.expires_at)}`}</small>
              </div>
            </div>
          ))}
        </section>
      )}
      <dialog className="signup-link-dialog" ref={createDialog} aria-labelledby="create-signup-link-title">
        <form ref={createForm} method="post" onSubmit={create}>
          <h2 id="create-signup-link-title">Create Signup Link</h2>
          <label>Email (optional)<input name="email" type="email" placeholder="Leave blank for any email" maxLength={254} /></label>
          <label>Expires in (days)<input name="days" type="number" defaultValue={7} min={1} max={365} required /></label>
          {error && <p role="alert">{error}</p>}
          <div className="signup-link-dialog-actions">
            <button type="button" className="signup-link-button" disabled={pending} onClick={() => createDialog.current?.close()}><ButtonIcon kind="close" />Cancel</button>
            <button type="submit" className="signup-link-button primary" disabled={pending}><ButtonIcon kind="add" />{pending ? "Creating…" : "Create Link"}</button>
          </div>
        </form>
      </dialog>
      <dialog className="signup-link-dialog" ref={revokeDialog} aria-labelledby="revoke-signup-link-title">
        <h2 id="revoke-signup-link-title">Revoke Invitation</h2>
        <p>This link will no longer be usable. Are you sure?</p>
        {error && <p role="alert">{error}</p>}
        <div className="signup-link-dialog-actions">
          <button type="button" className="signup-link-button" disabled={pending} onClick={() => revokeDialog.current?.close()}><ButtonIcon kind="close" />Cancel</button>
          <button type="button" className="signup-link-button danger" disabled={pending} onClick={revoke}><ButtonIcon kind="delete" />{pending ? "Revoking…" : "Revoke"}</button>
        </div>
      </dialog>
    </div>
  );
}
