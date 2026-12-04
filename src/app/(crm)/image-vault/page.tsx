import Link from "next/link";
import { z } from "zod";
import { ButtonIcon } from "@/components/button-icon";
import { can, isAdministrator } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { listVaultCatalog, listVaultProjects } from "@/features/image-vault/catalog";
import { VaultGallery } from "@/features/image-vault/gallery-controls";
import styles from "@/features/image-vault/gallery.module.css";

export default async function ImageVaultPage({ searchParams }: { searchParams: Promise<{ page?: string; projectId?: string; unused?: string }> }) {
  const user = await requirePermission("image_vault:read");
  const params = await searchParams;
  const requestedProjectId = z.uuid().safeParse(params.projectId).data;
  const unused = params.unused === "true";
  const admin = isAdministrator(user.role);
  const canEdit = admin && can(user, "projects:read");
  const canPublish = can(user, "image_vault:publish");
  const [filterProjects, projects] = await Promise.all([
    listVaultProjects(false),
    canEdit ? listVaultProjects(true) : [],
  ]);
  const projectId = filterProjects.some(({ id }) => id === requestedProjectId) ? requestedProjectId : undefined;
  const { images, total, page, lastPage } = await listVaultCatalog(params.page, projectId, unused);

  function pageUrl(number: number) {
    const query = new URLSearchParams({ page: String(number) });
    if (projectId) query.set("projectId", projectId);
    if (unused) query.set("unused", "true");
    return `/image-vault?${query}`;
  }

  return <section>
    <VaultGallery images={images} canDelete={admin} canEdit={canEdit} canPublish={canPublish}
      projects={projects} filterProjects={filterProjects} projectId={projectId} unused={unused} page={page} lastPage={lastPage} total={total} />
    {lastPage > 1 && <nav className={styles.pagination} aria-label="Image Vault pages">
      {page > 1 && <Link className={styles.button} href={pageUrl(page - 1)}>
        <ButtonIcon kind="arrow-left" style={{ marginInlineStart: 0 }} />Previous
      </Link>}
      <span>Page {page} of {lastPage}</span>
      {page < lastPage && <Link className={styles.button} href={pageUrl(page + 1)}>
        <ButtonIcon kind="arrow-right" style={{ marginInlineStart: 0 }} />Next
      </Link>}
    </nav>}
  </section>;
}
