import type { CatalogChange } from "./catalog-model";

export async function saveCatalogChange(change: CatalogChange) {
  const response = await fetch("/api/image-vault/bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Image-Vault": "1" },
    body: JSON.stringify(change),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || "Unable to update the selected images.");
  return result as { updated: number; missing: string[]; links: { id: string; publicUrl: string }[] };
}
