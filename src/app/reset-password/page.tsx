import Image from "next/image";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getDbPool } from "@/lib/db";
import { RequiredPasswordForm } from "@/features/auth/required-password-form";
import styles from "@/features/auth/login.module.css";

export default async function ResetPasswordPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user?.id) redirect("/login");
  const { rows } = await getDbPool().query<{ password_reset_required: boolean }>(
    `SELECT password_reset_required FROM public.crm_users
     WHERE auth_user_id = $1 AND is_active = true AND deleted_at IS NULL LIMIT 1`, [session.user.id],
  );
  if (!rows[0]) redirect("/login");
  if (!rows[0].password_reset_required) redirect("/");

  // Intentionally outside the CRM layout: no sidebar, menu, or navigation.
  return <main className={styles.page}><div className={styles.content}>
    <header className={styles.header}><Image src="/images/acc-logo.svg" alt="ACC Cabinet CRM" width={267} height={77} className={styles.logo} /></header>
    <RequiredPasswordForm />
  </div></main>;
}
