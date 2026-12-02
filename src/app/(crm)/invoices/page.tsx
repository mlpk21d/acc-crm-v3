import { requirePermission } from "@/features/auth/session";
import { PagePlaceholder } from "@/components/page-placeholder";

export default async function InvoicesPage() {
  await requirePermission("invoices:read");
  return (
    <PagePlaceholder
      title="Invoices"
      description="Create, review, and manage customer invoices."
    />
  );
}
