"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { ButtonIcon } from "@/components/button-icon";
import { saveContactComment } from "./actions";
import { ContactCommentEditor } from "./contact-comment-editor";

export function ContactCommentModal({ contactId, commentHtml, canEdit }: {
  contactId: string;
  commentHtml: string;
  canEdit: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open || !dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    dialog.current.querySelector<HTMLElement>('[role="textbox"]')?.focus();
  }, [open]);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      try {
        const result = await saveContactComment(form);
        if (result.error) {
          setError(result.error);
          return;
        }
        dialog.current?.close();
      } catch {
        setError("Unable to save the comment. Try again.");
      }
    });
  }

  if (!canEdit && !commentHtml) return "—";
  const title = commentHtml ? "View comment" : "Add comment";

  return (
    <>
      <button
        ref={trigger}
        className={`contact-list-icon${commentHtml ? "" : " contact-list-icon--muted"}`}
        type="button"
        title={title}
        aria-label={title}
        aria-haspopup="dialog"
        onClick={() => { setError(""); setOpen(true); }}
      >
        <ButtonIcon kind="comment" />
      </button>
      {open && (
        <dialog
          className="contact-comment-dialog"
          ref={dialog}
          aria-labelledby={titleId}
          onCancel={(event) => { if (pending) event.preventDefault(); }}
          onClose={() => { setOpen(false); trigger.current?.focus(); }}
          onClick={(event) => {
            if (event.target === event.currentTarget && !pending) event.currentTarget.close();
          }}
        >
          <header>
            <h2 id={titleId}>Comment</h2>
            <button className="contact-list-icon" type="button" aria-label="Close" title="Close" disabled={pending} onClick={() => dialog.current?.close()}>
              <ButtonIcon kind="close" />
            </button>
          </header>
          <form className="contact-comment-body" method="post" onSubmit={save}>
            <input type="hidden" name="id" value={contactId} />
            <ContactCommentEditor initialHtml={commentHtml} readOnly={!canEdit} />
            {error && <p className="contact-form-error" role="alert">{error}</p>}
            <div className="contact-comment-actions">
              <button className="signup-link-button" type="button" disabled={pending} onClick={() => dialog.current?.close()}>
                <ButtonIcon kind="close" />{canEdit ? "Cancel" : "Close"}
              </button>
              {canEdit && (
                <button className="signup-link-button primary" type="submit" disabled={pending}>
                  <ButtonIcon kind="save" />{pending ? "Saving…" : "Save Comment"}
                </button>
              )}
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
