"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import styles from "@/features/auth/login.module.css";

function OneTimeLoginContent() {
  const router = useRouter();
  const params = useSearchParams();
  // Keep the initial token after removing it from the address bar.
  const [token] = useState(() => params.get("token"));
  const validToken = token !== null && /^[a-f0-9]{64}$/.test(token);
  const started = useRef(false);
  const [redemptionError, setRedemptionError] = useState<string | null>(null);
  const error = validToken ? redemptionError : "This sign-in link is invalid.";

  useEffect(() => {
    if (started.current || !validToken) return;
    started.current = true;
    // Remove the credential from browser history as soon as it is read.
    window.history.replaceState({}, "", "/one-time-login");
    void (async () => {
      try {
        const response = await fetch("/api/auth/crm-one-time-login/redeem", {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          cache: "no-store",
          body: JSON.stringify({ token }),
        });
        if (!response.ok) throw new Error("invalid");
        router.replace("/reset-password");
        router.refresh();
      } catch {
        setRedemptionError("This link is invalid, expired, or has already been used. Request a new link from an administrator.");
      }
    })();
  }, [token, validToken, router]);

  return <main className={styles.page}><div className={styles.content}>
    <header className={styles.header}><Image src="/images/acc-logo.svg" alt="ACC Cabinet CRM" width={267} height={77} className={styles.logo} /></header>
    <div className={styles.form}><h1 style={{ margin: 0, fontSize: 22 }}>One-Time Sign In</h1>
      {error ? <p className={styles.error} role="alert">{error}</p> : <p role="status">Verifying your link…</p>}
    </div>
  </div></main>;
}

export default function OneTimeLoginPage() {
  return <Suspense fallback={<main style={{ padding: 32 }} role="status">Verifying your link…</main>}><OneTimeLoginContent /></Suspense>;
}
