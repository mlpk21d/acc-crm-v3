"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";

import { requireAdmin, requirePermission } from "@/features/auth/session";
import { getDbPool } from "@/lib/db";
import { persistInvoice, persistInvoiceSettings } from "./data";
import { invoiceLogo } from "./model";
import { invoicePartySchema, invoiceSchema } from "./validation";

export async function saveInvoice(input: unknown): Promise<{ error: string | null }> {
  const actor = await requirePermission("invoices:write");
  const parsed = invoiceSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: `${issue.path.join(" / ")} — ${issue.message}` };
  }
  try {
    if (await persistInvoice(parsed.data, actor.id) === "conflict") {
      return { error: "This invoice changed or was deleted. Reload before saving again." };
    }
  } catch {
    return { error: "Unable to save the invoice. Try again." };
  }
  revalidatePath("/invoices");
  revalidatePath(`/invoices/${parsed.data.id}`, "layout");
  return { error: null };
}

export async function deleteInvoice(id: string): Promise<{ error: string | null }> {
  const actor = await requireAdmin("invoices:write");
  if (!z.uuid().safeParse(id).success) return { error: "Invalid invoice." };
  const result = await getDbPool().query(`
    UPDATE public.invoices SET deleted_at=now(), updated_at=now(), updated_by=$2, revision=revision+1
    WHERE id=$1 AND deleted_at IS NULL
  `, [id, actor.id]);
  if (!result.rowCount) return { error: "Invoice not found." };
  revalidatePath("/invoices");
  revalidatePath(`/invoices/${id}`, "layout");
  return { error: null };
}

export async function saveInvoiceSettings(form: FormData): Promise<{ error: string | null; logo?: string | null }> {
  await requirePermission("invoices:write");
  const parsed = invoicePartySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the company information, email, and website." };
  const file = form.get("logo");
  const limit = 2 * 1024 * 1024;
  let image: Buffer | null = null;

  if (file instanceof File && file.size > 0) {
    if (file.size > limit) return { error: "Choose a logo up to 2 MB." };
    try {
      const bytes = Buffer.from(await file.arrayBuffer());
      const source = sharp(bytes, { limitInputPixels: 16_000_000 });
      const { format } = await source.metadata();
      if (!format || !["png", "jpeg", "svg", "webp", "gif"].includes(format)) {
        return { error: "Choose a PNG, JPG, SVG, WebP, or GIF image." };
      }
      if (format === "svg" && /<!|<\s*(?:image|foreignObject|script)\b|\b(?:href|src)\s*=\s*["'](?!#)|url\((?!\s*["']?#)/i.test(bytes.toString("utf8"))) {
        return { error: "Use an SVG with embedded shapes or upload a PNG or JPG." };
      }
      image = await source.rotate().resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true }).webp({ quality: 90 }).toBuffer();
      if (image.length > limit) return { error: "Choose a smaller logo." };
    } catch {
      return { error: "Unable to read the logo image." };
    }
  }

  let logo: string | null;
  try {
    logo = invoiceLogo(await persistInvoiceSettings(parsed.data, image, form.get("removeLogo") === "yes"));
  } catch {
    return { error: "Unable to save invoice settings. Try again." };
  }
  revalidatePath("/invoices/settings");
  revalidatePath("/invoices/new");
  return { error: null, logo };
}
