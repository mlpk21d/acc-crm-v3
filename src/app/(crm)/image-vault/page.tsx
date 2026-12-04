import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonIcon } from "@/components/button-icon";
import { isAdministrator } from "@/features/auth/permissions";
import { requireCrmUser } from "@/features/auth/session";
import { canBrowseImageVault } from "@/features/image-vault/access";
import { VaultCard, VaultUpload } from "@/features/image-vault/gallery-controls";
import styles from "@/features/image-vault/gallery.module.css";
import { listVaultImages } from "@/features/image-vault/storage";

export default async function ImageVaultPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const user = await requireCrmUser();
  if (!canBrowseImageVault(user.role)) redirect("/forbidden");

  const admin = isAdministrator(user.role);
  const { images, total, page, lastPage } = await listVaultImages((await searchParams).page);
  return <section>
    <div className="page-heading">
      <div><h1>Image Vault</h1><p>{total} {total === 1 ? "image" : "images"}</p></div>
      {admin && <VaultUpload page={page} />}
    </div>
    {images.length ? <div className={styles.grid}>
      {images.map((image) => <VaultCard key={`${image.id}:${image.used}`} image={image} canDelete={admin} />)}
    </div> : <div className="content-card"><p className={styles.empty}>No images in the vault yet.</p></div>}
    {lastPage > 1 && <nav className={styles.pagination} aria-label="Image Vault pages">
      {page > 1 && <Link className={styles.button} href={`/image-vault?page=${page - 1}`}>
        <ButtonIcon kind="arrow-left" style={{ marginInlineStart: 0 }} />Previous
      </Link>}
      <span>Page {page} of {lastPage}</span>
      {page < lastPage && <Link className={styles.button} href={`/image-vault?page=${page + 1}`}>
        <ButtonIcon kind="arrow-right" style={{ marginInlineStart: 0 }} />Next
      </Link>}
    </nav>}
  </section>;
}
