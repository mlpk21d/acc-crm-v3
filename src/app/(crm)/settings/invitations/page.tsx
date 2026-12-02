import { requirePermission } from "@/features/auth/session";
import { listInvitations } from "@/features/invitations/data";
import { SignupLinks } from "@/features/invitations/signup-links";
import { SettingsFrame } from "@/features/settings/settings-frame";
import { getDbPool } from "@/lib/db";

export default async function InvitationsPage() {
  await requirePermission("settings:manage");
  return (
    <SettingsFrame active="signup">
      <SignupLinks invitations={await listInvitations(getDbPool())} />
    </SettingsFrame>
  );
}
