import Link from "next/link";
import type { ReactNode } from "react";

import { ButtonIcon } from "@/components/button-icon";

const tabs = [
  { id: "dropdowns", href: "/settings", label: "Dropdown Options", icon: "filter" },
  { id: "signup", href: "/settings/invitations", label: "Signup Links", icon: "user-add" },
  { id: "import", href: "/settings?tab=import", label: "Import", icon: "upload" },
] as const;

export function SettingsFrame({ active, children, showSignup = false }: { active: (typeof tabs)[number]["id"]; children: ReactNode; showSignup?: boolean }) {
  return (
    <section>
      <div className="page-heading">
        <div><h1>Settings</h1><p>Manage application configuration and tools</p></div>
      </div>
      <nav className="crm-settings-primary-tabs" aria-label="Settings sections">
        {tabs.filter(({ id }) => id !== "signup" || showSignup).map(({ id, href, label, icon }) => (
          <Link key={id} href={href} className={id === active ? "active" : ""} aria-current={id === active ? "page" : undefined}>
            <ButtonIcon kind={icon} />{label}
          </Link>
        ))}
      </nav>
      {children}
    </section>
  );
}
