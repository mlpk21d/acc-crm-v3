"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { ButtonIcon } from "@/components/button-icon";

export function DeleteRecordButton({ id, label, confirmation, returnTo, action, disabled, iconOnly = false }: {
  id: string;
  label: string;
  confirmation: string;
  returnTo: string;
  action: (id: string) => Promise<{ error: string | null }>;
  disabled?: boolean;
  iconOnly?: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function remove() {
    if (!window.confirm(confirmation)) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await action(id);
        if (result.error) setError(result.error);
        else router.replace(returnTo);
      } catch {
        setError("Unable to delete this record. Try again.");
      }
    });
  }

  return (
    <div className="crm-record-delete">
      <button className={iconOnly ? "invoice-row-action invoice-row-delete" : "crm-record-delete-button"} type="button"
        aria-label={iconOnly ? label : undefined} title={iconOnly ? label : undefined} disabled={disabled || pending} onClick={remove}>
        <ButtonIcon kind="delete" />{!iconOnly && (pending ? "Deleting…" : label)}
      </button>
      {error && <p className="contact-form-error" role="alert">{error}</p>}
    </div>
  );
}
