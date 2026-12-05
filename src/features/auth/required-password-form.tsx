"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ButtonIcon } from "@/components/button-icon";
import { submitRequiredPassword } from "./reset-password-actions";
import styles from "./login.module.css";

export function RequiredPasswordForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const result = await submitRequiredPassword(String(data.get("password") || ""), String(data.get("confirm") || ""));
      if (result.error) {
        setError(result.error);
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Unable to reset password. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <form className={styles.form} onSubmit={submit} aria-busy={busy}>
    <h1 style={{ margin: 0, fontSize: 24 }}>Reset Password</h1>
    <label className={styles.field} htmlFor="password">Enter Password
      <input className={styles.input} name="password" id="password" type="password" minLength={8} maxLength={128} autoComplete="new-password" required />
    </label>
    <label className={styles.field} htmlFor="confirm">Confirm Password
      <input className={styles.input} name="confirm" id="confirm" type="password" minLength={8} maxLength={128} autoComplete="new-password" required />
    </label>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <button type="submit" className={styles.submit} disabled={busy}><ButtonIcon kind="save" style={{ marginInlineStart: 0 }} />{busy ? "Saving…" : "Submit"}</button>
  </form>;
}
