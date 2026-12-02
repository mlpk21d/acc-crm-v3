import { requirePermission } from "@/features/auth/session";
import { PagePlaceholder } from "@/components/page-placeholder";

export default async function FilesPage() {
  await requirePermission("files:read");
  return <PagePlaceholder title="Files" description="Browse and manage files."/>;
}
