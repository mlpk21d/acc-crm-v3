"use client";

import { useState } from "react";
import { ButtonIcon } from "@/components/button-icon";
import { crmRoleLabels, type CrmRole } from "@/features/auth/permissions";
import { usePresence, type PresenceUser } from "./presence-provider";

function roleLabel(role: string) { return crmRoleLabels[role as CrmRole] ?? role; }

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

export function OnlineUsersWidget() {
  const { users, onlineCount, loading, unavailable } = usePresence();
  const active = users.filter((user) => user.status === "online");
  return <section className="content-card dashboard-panel presence-widget">
    <header><h2><ButtonIcon kind="people" />Online Users</h2><span className="presence-count">{unavailable ? "Unavailable" : `${onlineCount} online`}</span></header>
    {active.length ? <ul className="presence-widget-list">{active.map((user) => <li key={user.id}>
      <span className="presence-initials" aria-hidden="true">{user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
      <div className="presence-person"><strong>{user.name}</strong><small>{roleLabel(user.role)}</small></div>
      <span className="presence-when"><PresenceDot status="online" />{activityLabel(user.lastActivityAt)}</span>
    </li>)}</ul> : <p className="dashboard-empty">{loading ? "Loading online users…" : unavailable ? "Unable to load presence. Check the server logs and database migration." : "No users are currently online."}</p>}
  </section>;
}

export function SidebarPresence() {
  const { users, onlineCount, loading, unavailable } = usePresence();
  const [expanded, setExpanded] = useState(false);
  const active = users.filter((user) => user.status === "online");
  return <div className="sidebar-presence">
    <button type="button" className="sidebar-presence-toggle" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
      <ButtonIcon kind="people" /><PresenceDot status={onlineCount ? "online" : "offline"} />
      <span>{loading ? "Checking users…" : unavailable ? "Presence unavailable" : `${onlineCount} users online`}</span>
      <span aria-hidden="true">{expanded ? "⌃" : "⌄"}</span>
    </button>
    {expanded && <ul className="sidebar-presence-list">{active.length ? active.map((user) =>
      <li key={user.id}><PresenceDot status="online" /><span>{user.name}</span></li>
    ) : <li>{unavailable ? "Unable to load presence" : "No users currently online"}</li>}</ul>}
  </div>;
}
