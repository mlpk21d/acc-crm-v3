import { createHash } from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";

import { getDbPool } from "@/lib/db";

export const oneTimeLoginPlugin = () => ({
  id: "crm-one-time-login",
  endpoints: {
    redeemCrmLogin: createAuthEndpoint("/crm-one-time-login/redeem", {
      method: "POST",
      body: z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }),
    }, async (ctx) => {
      const tokenHash = createHash("sha256").update(ctx.body.token).digest("hex");
      const client = await getDbPool().connect();
      let authUserId: string;
      try {
        await client.query("BEGIN");
        const { rows } = await client.query<{ auth_user_id: string }>(`
          UPDATE public.crm_one_time_login_links l
          SET used_at = now()
          FROM public.crm_users u
          WHERE l.token_hash = $1
            AND l.crm_user_id = u.id
            AND l.used_at IS NULL
            AND l.expires_at > now()
            AND u.role <> 'super_admin'
            AND u.is_active = true
            AND u.deleted_at IS NULL
            AND u.auth_user_id IS NOT NULL
          RETURNING u.auth_user_id
        `, [tokenHash]);
        if (!rows[0]) {
          await client.query("ROLLBACK");
          throw new APIError("UNAUTHORIZED", { message: "This sign-in link is invalid, expired, or has already been used." });
        }
        authUserId = rows[0].auth_user_id;
        await client.query(`
          UPDATE public.crm_users SET password_reset_required = true, updated_at = now()
          WHERE auth_user_id = $1
        `, [authUserId]);
        // Discard any previously authenticated sessions for the account.
        await client.query('DELETE FROM public."session" WHERE "userId" = $1', [authUserId]);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }

      const user = await ctx.context.internalAdapter.findUserById(authUserId);
      if (!user) throw new APIError("UNAUTHORIZED", { message: "Account unavailable." });
      const session = await ctx.context.internalAdapter.createSession(authUserId);
      if (!session) throw new APIError("INTERNAL_SERVER_ERROR", { message: "Unable to create a session." });
      await setSessionCookie(ctx, { session, user });
      return ctx.json({ success: true, redirect: "/reset-password" });
    }),
  },
  rateLimit: [{
    pathMatcher: (path: string) => path === "/crm-one-time-login/redeem",
    window: 60,
    max: 10,
  }],
}) satisfies BetterAuthPlugin;
