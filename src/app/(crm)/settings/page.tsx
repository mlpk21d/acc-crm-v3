import { isAdministrator } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { DropdownSettings, type Option } from "@/features/settings/dropdown-settings";
import { JkPriceImporter } from "@/features/settings/jk-price-importer";
import { SettingsFrame } from "@/features/settings/settings-frame";
import { getDbPool } from "@/lib/db";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requirePermission("settings:manage");
  if ((await searchParams).tab === "import") {
    return <SettingsFrame active="import" showSignup={isAdministrator(user.role)}><JkPriceImporter /></SettingsFrame>;
  }

  const { rows } = await getDbPool().query<Option>(
    "SELECT id,category,value,label,color,active,sort_order FROM public.crm_settings_options WHERE category = ANY($1::text[]) ORDER BY category,sort_order,label,id",
    [["type", "region", "status", "project_status", "manufacturer"]],
  );
  return <SettingsFrame active="dropdowns" showSignup={isAdministrator(user.role)}><DropdownSettings options={rows} /></SettingsFrame>;
}
