"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ACTIVITY_THROTTLE_MS, PRESENCE_REFRESH_MS, type PresenceStatus } from "./status";

export type PresenceUser = { id: string; name: string; role: string; status: PresenceStatus; lastActivityAt: string | null };
type PresenceFeed = { users: PresenceUser[]; onlineCount: number; serverTime: string };
type PresenceContext = PresenceFeed & { loading: boolean; unavailable: boolean; refresh: () => void };
const PresenceContext = createContext<PresenceContext | null>(null);

export function usePresence(): PresenceContext {
  const value = useContext(PresenceContext);
  if (!value) throw new Error("Presence provider is missing");
  return value;
}

export function PresenceProvider({ children, canView }: { children: ReactNode; canView: boolean }) {
  const [feed, setFeed] = useState<PresenceFeed>({ users: [], onlineCount: 0, serverTime: "" });
  const [loading, setLoading] = useState(canView);
  const [refreshKey, setRefreshKey] = useState(0);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let stopped = false;
    let lastAttempt = 0;
    let pending = false;
    let trailing: ReturnType<typeof setTimeout> | undefined;
    let sending = false;
    const report = async () => {
      if (stopped || document.visibilityState !== "visible" || sending || !pending) return;
      const elapsed = Date.now() - lastAttempt;
      if (lastAttempt && elapsed < ACTIVITY_THROTTLE_MS) {
        trailing ??= setTimeout(() => { trailing = undefined; void report(); }, ACTIVITY_THROTTLE_MS - elapsed);
        return;
      }
      pending = false;
      sending = true;
      lastAttempt = Date.now();
      try {
        const response = await fetch("/api/presence/activity", { method: "POST", credentials: "same-origin", cache: "no-store" });
        if (!response.ok) {
          // A transient auth or network failure must not disable future interactions.
          console.warn("[CRM presence] Activity request failed:", response.status);
        }
      } catch {
        // Presence reporting is best effort and must never break the app.
      } finally {
        sending = false;
        if (pending && !stopped) void report();
      }
    };
    const activity = (event?: Event) => {
      if (event && !event.isTrusted) return;
      if (document.visibilityState !== "visible" || stopped) return;
      pending = true;
      void report();
    };
    const visibility = () => {
      if (document.visibilityState !== "visible") {
        pending = false;
        if (trailing) clearTimeout(trailing);
        trailing = undefined;
      }
      // Returning to a tab does not itself count as activity.
    };
    // The initial authenticated navigation represents deliberate app usage.
    activity();
    for (const name of ["pointerdown", "keydown", "wheel", "touchstart", "submit"] as const)
      document.addEventListener(name, activity, { passive: true });
    document.addEventListener("visibilitychange", visibility);
    return () => {
      stopped = true;
      if (trailing) clearTimeout(trailing);
      for (const name of ["pointerdown", "keydown", "wheel", "touchstart", "submit"] as const)
        document.removeEventListener(name, activity);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  useEffect(() => {
    if (!canView) return;
    let stopped = false;
    let inFlight = false;
    const refresh = async () => {
      if (stopped || inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      try {
        const response = await fetch("/api/presence", { credentials: "same-origin", cache: "no-store" });
        if (!response.ok) {
          if (!stopped) {
            setFeed({ users: [], onlineCount: 0, serverTime: "" });
            setUnavailable(true);
          }
        } else {
          const data = (await response.json()) as PresenceFeed;
          if (!stopped) { setFeed(data); setUnavailable(false); }
        }
      } catch {
        // Do not affect authentication or navigation during a transient outage.
        if (!stopped) { setFeed({ users: [], onlineCount: 0, serverTime: "" }); setUnavailable(true); }
      } finally {
        inFlight = false;
        if (!stopped) setLoading(false);
      }
    };
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    const interval = setInterval(() => void refresh(), PRESENCE_REFRESH_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    void refresh();
    return () => {
      stopped = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [canView, refreshKey]);

  return <PresenceContext.Provider value={{ ...(canView ? feed : { users: [], onlineCount: 0, serverTime: "" }), loading: canView && loading, unavailable: canView && unavailable, refresh: () => setRefreshKey((key) => key + 1) }}>{children}</PresenceContext.Provider>;
}
