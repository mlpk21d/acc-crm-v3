export const ONLINE_WINDOW_MS = 5 * 60_000;
export const AWAY_WINDOW_MS = 15 * 60_000;
export const ACTIVITY_THROTTLE_MS = 60_000;
export const PRESENCE_REFRESH_MS = 30_000;

export type PresenceStatus = "online" | "away" | "offline";

export function presenceStatus(lastActivity: string | Date | null, hasValidSession: boolean, now = Date.now()): PresenceStatus {
  if (!lastActivity || !hasValidSession) return "offline";
  const time = new Date(lastActivity).getTime();
  if (!Number.isFinite(time)) return "offline";
  const elapsed = Math.max(0, now - time);
  if (elapsed < ONLINE_WINDOW_MS) return "online";
  if (elapsed < AWAY_WINDOW_MS) return "away";
  return "offline";
}
