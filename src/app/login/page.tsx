import Image from "next/image";

import { LoginForm } from "@/features/auth/login-form";
import styles from "@/features/auth/login.module.css";

export default function LoginPage() {
  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <header className={styles.header}>
          <h1>
            <Image src="/images/acc-logo.svg" alt="ACC Cabinet CRM" width={267} height={77}
              className={styles.logo} loading="eager" />
          </h1>
          <p>Sign in to your account</p>
        </header>
        <LoginForm />
        <p className={styles.footer}>Need an account? Ask an admin for an invitation link.</p>
      </div>
    </main>
  );
}
