import type { Pool } from "pg";
import { presenceStatus, type PresenceStatus } from "./status.ts";

export type PresenceUser = {
  id: string;
  name: string;
  role: string;
  lastActivityAt: string | null;
  status: PresenceStatus;
};

type PresenceRow = {
  id: string;
  display_name: string;
  role: string;
  last_activity_at: Date | null;
  has_valid_session: boolean;
};

/** At most one persisted activity per minute, even with concurrent tabs. */
export async function recordActivity(pool: Pool, userId: string): Promise<void> {
  await pool.query(`
    INSERT INTO public.user_presence (user_id, last_activity_at, updated_at)
    VALUES ($1, now(), now())
    ON CONFLICT (user_id) DO UPDATE
      SET last_activity_at = now(), updated_at = now()
    WHERE public.user_presence.last_activity_at <= now() - interval '55 seconds'
  `, [userId]);
}

export async function readPresence(pool: Pool): Promise<{ users: PresenceUser[]; onlineCount: number; serverTime: string }> {
  const { rows } = await pool.query<PresenceRow>(`
    SELECT u.id, u.display_name, u.role, p.last_activity_at,
      EXISTS (
        SELECT 1 FROM public."session" s
        WHERE s."userId" = u.auth_user_id AND s."expiresAt" > now()
      ) AS has_valid_session
    FROM public.crm_users u
    LEFT JOIN public.user_presence p ON p.user_id = u.id
    WHERE u.deleted_at IS NULL AND u.is_active = true
    ORDER BY p.last_activity_at DESC NULLS LAST, u.display_name ASC
  `);
  const now = Date.now();
  const users = rows.map((row) => ({
    id: row.id,
    name: row.display_name,
    role: row.role,
    lastActivityAt: row.last_activity_at?.toISOString() ?? null,
    status: presenceStatus(row.last_activity_at, row.has_valid_session, now),
  }));
  return { users, onlineCount: users.filter((user) => user.status === "online").length, serverTime: new Date(now).toISOString() };
}
