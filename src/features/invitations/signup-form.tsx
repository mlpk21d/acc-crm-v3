"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { completeSignup } from "./actions";

export function SignupForm() {
  const codeInput = useRef<HTMLInputElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const { search, hash } = window.location;
    const token = new URLSearchParams(search).get("token")
      ?? new URLSearchParams(hash.slice(1)).get("token");
    if (token && codeInput.current && !codeInput.current.value) {
      codeInput.current.value = token;
    }
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    startTransition(async () => {
      const result = await completeSignup(form);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <main className="signup-account-page">
      <header>
        <span><ButtonIcon kind="shield" /></span>
        <h1>Create Account</h1>
        <p>Complete your invitation signup</p>
      </header>
      <form className="content-card signup-account-form" method="post" onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" placeholder="you@company.com" maxLength={254} required /></label>
        <div className="signup-account-names">
          <label>First Name<input name="firstName" autoComplete="given-name" maxLength={100} required /></label>
          <label>Last Name<input name="lastName" autoComplete="family-name" maxLength={100} required /></label>
        </div>
        <div className="signup-account-password">
          <label>Password<input name="password" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Min 8 characters" minLength={8} maxLength={128} required /></label>
          <button type="button" className="signup-link-button" aria-label={showPassword ? "Hide passwords" : "Show passwords"} onClick={() => setShowPassword(!showPassword)}>
            <ButtonIcon kind={showPassword ? "eye-off" : "eye"} />
          </button>
        </div>
        <label>Confirm Password<input name="confirmPassword" type={showPassword ? "text" : "password"} autoComplete="new-password" maxLength={128} required /></label>
        <label>Invite Code<input ref={codeInput} name="token" placeholder="Enter your invitation code" maxLength={43} autoComplete="off" spellCheck={false} required /></label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="signup-link-button primary" disabled={pending}><ButtonIcon kind="user-add" />{pending ? "Creating…" : "Create Account"}</button>
      </form>
      <Link href="/login" className="signup-account-back">Back to login</Link>
    </main>
  );
}
