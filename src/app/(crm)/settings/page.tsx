import Link from "next/link";

import { ButtonIcon } from "@/components/button-icon";
import { can, isAdministrator } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { ContactImporter } from "@/features/settings/contact-importer";
import { DropdownSettings, type Option } from "@/features/settings/dropdown-settings";
import { JkPriceImporter } from "@/features/settings/jk-price-importer";
import { SettingsFrame } from "@/features/settings/settings-frame";
import { getDbPool } from "@/lib/db";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string; importer?: string }> }) {
  const user = await requirePermission("settings:manage");
  const { tab, importer } = await searchParams;
  const admin = isAdministrator(user.role);
  if (tab === "import") {
    const canImportContacts = admin && can(user, "contacts:write");
    const showContacts = canImportContacts && importer !== "jk";

    return (
      <SettingsFrame active="import" showSignup={admin}>
        {canImportContacts && (
          <nav className="crm-settings-import-tabs" aria-label="Import tools">
            <Link href="/settings?tab=import" className={`crm-jk-import-button${showContacts ? " primary" : ""}`}
              aria-current={showContacts ? "page" : undefined}>
              <ButtonIcon kind="people" />Import Contacts
            </Link>
            <Link href="/settings?tab=import&importer=jk" className={`crm-jk-import-button${!showContacts ? " primary" : ""}`}
              aria-current={!showContacts ? "page" : undefined}>
              <ButtonIcon kind="cabinet" />Import J&amp;K Price List
            </Link>
          </nav>
        )}
        {showContacts ? <ContactImporter /> : <JkPriceImporter showHeading={!canImportContacts} />}
      </SettingsFrame>
    );
  }

  const { rows } = await getDbPool().query<Option>(
    "SELECT id,category,value,label,color,active,sort_order FROM public.crm_settings_options WHERE category = ANY($1::text[]) ORDER BY category,sort_order,label,id",
    [["type", "region", "status", "project_status", "manufacturer"]],
  );
  return <SettingsFrame active="dropdowns" showSignup={admin}><DropdownSettings options={rows} /></SettingsFrame>;
}
