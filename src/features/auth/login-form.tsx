"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { createAuthClient } from "better-auth/react";

import { ButtonIcon } from "@/components/button-icon";
import styles from "./login.module.css";

const authClient = createAuthClient();

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const { error: signInError } = await authClient.signIn.email({
        email: String(data.get("email") ?? ""),
        password: String(data.get("password") ?? ""),
        rememberMe: data.has("rememberMe"),
      });
      if (signInError) {
        if (signInError.code === "CROSS_SITE_NAVIGATION_LOGIN_BLOCKED") {
          setError("Your browser blocked sign-in for security reasons. Open this app directly at its configured URL and try again.");
        } else {
          setError("Invalid credentials or account unavailable.");
        }
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Unable to sign in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit} aria-busy={busy}>
      <div className={styles.field}>
        <label htmlFor="email">Email<span className={styles.required} aria-hidden="true">*</span></label>
        <input className={styles.input} id="email" name="email" type="email"
          placeholder="you@company.com" autoComplete="email" required />
      </div>
      <div className={styles.field}>
        <label htmlFor="password">Password<span className={styles.required} aria-hidden="true">*</span></label>
        <div className={styles.passwordField}>
          <input className={styles.input} id="password" name="password" type={showPassword ? "text" : "password"}
            placeholder="Enter your password" autoComplete="current-password" required />
          <button type="button" className={styles.passwordToggle} aria-controls="password"
            aria-label={showPassword ? "Hide password" : "Show password"}
            onClick={() => setShowPassword(!showPassword)}>
            <ButtonIcon kind={showPassword ? "eye-off" : "eye"} width={16} height={16} style={{ marginInlineStart: 0 }} />
          </button>
        </div>
      </div>
      <label className={styles.remember}>
        <input type="checkbox" name="rememberMe" defaultChecked />
        Remember me
      </label>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button type="submit" className={styles.submit} disabled={busy}>
        <ButtonIcon kind="login" style={{ marginInlineStart: 0 }} />
        {busy ? "Signing in…" : "Sign In"}
      </button>
    </form>
  );
}
