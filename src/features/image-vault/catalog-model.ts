import { z } from "zod";
import type { VaultImage } from "./storage";

const imageId = z.string().regex(/^\d{13}-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
const imageIds = z.array(imageId).min(1).max(1000);
const text = (max: number) => z.string().trim().max(max);

export const detailsSchema = z.object({
  projectId: z.uuid().nullable(),
  builder: text(180),
  designer: text(180),
  town: text(180),
  instagramHandles: text(500),
  captionNotes: text(2000),
});

export type VaultDetails = z.infer<typeof detailsSchema>;
export type VaultCatalogImage = VaultImage & {
  details: VaultDetails & { projectName: string | null };
  publicUrl: string | null;
};
export type VaultProjectChoice = { id: string; name: string; designer: string | null };

export const emptyVaultDetails: VaultDetails = {
  projectId: null, builder: "", designer: "", town: "", instagramHandles: "", captionNotes: "",
};

export const catalogChangeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("make-public"), ids: imageIds }),
  z.object({ action: z.literal("make-private"), ids: imageIds }),
  z.object({ action: z.literal("assign-project"), ids: imageIds, projectId: z.uuid().nullable() }),
  z.object({ action: z.literal("edit-details"), ids: imageIds, details: detailsSchema }),
]);

export type CatalogChange = z.infer<typeof catalogChangeSchema>;
