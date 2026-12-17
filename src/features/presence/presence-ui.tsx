"use client";

import { useState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import { usePresence, type PresenceUser } from "./presence-provider";

export function activityLabel(timestamp: string | null, now = Date.now()) {
  if (!timestamp) return "Never";
  const delta = Math.max(0, now - new Date(timestamp).getTime());
  if (delta < 60_000) return "Now";
  if (delta < 3_600_000) return `${Math.floor(delta / 60_000)} min ago`;
  if (delta < 86_400_000) return `${Math.floor(delta / 3_600_000)} hr ago`;
  return `${Math.floor(delta / 86_400_000)} days ago`;
}

export function PresenceDot({ status }: { status: PresenceUser["status"] }) {
  return <span className={`presence-dot presence-dot--${status}`} role="img" aria-label={status} title={status} />;
}

export function SidebarPresence() {
  const { users, onlineCount, loading, unavailable } = usePresence();
  const [expanded, setExpanded] = useState(false);
  const active = users.filter((user) => user.status === "online");
  return <div className="sidebar-presence">
    <button type="button" className="sidebar-presence-toggle" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
      <ButtonIcon kind="people" /><PresenceDot status={onlineCount ? "online" : "offline"} />
      <span>{loading ? "Checking users…" : unavailable ? "Presence unavailable" : `${onlineCount} ${onlineCount === 1 ? "user" : "users"} online`}</span>
      <span aria-hidden="true">{expanded ? "⌃" : "⌄"}</span>
    </button>
    {expanded && <ul className="sidebar-presence-list">{active.length ? active.map((user) =>
      <li key={user.id}><PresenceDot status="online" /><span>{user.name}</span></li>
    ) : <li>{unavailable ? "Unable to load presence" : "No users currently online"}</li>}</ul>}
  </div>;
}
