"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin, requirePermission } from "@/features/auth/session";
import { getDbPool } from "@/lib/db";

import { contactCommentSchema, contactEditFields, contactFields as fields, parseContactEditForm, parseContactForm, parseContactId } from "@/features/contacts/validation";

import { sanitizeContactComment } from "@/features/contacts/comment-html";

export type ContactFormState = {
  error: string | null;
  fields: Record<string, string>;
};

export async function saveContact(_previous: ContactFormState, formData: FormData): Promise<ContactFormState> {

  const user = await requirePermission("contacts:write");
  const idInput = formData.get("id");
  const id = parseContactId(idInput);
  if (idInput && !id.success) return { error: "Invalid contact identifier.", fields: {} };

  const columns = id.success ? contactEditFields : fields;
  const formValues = () => Object.fromEntries(
    [...columns, "contacted", "last_contacted_date"].map((field) => [field, String(formData.get(field) ?? "")]),
  );
  let savedId: string;
  try {
    if (id.success) {
      const parsed = parseContactEditForm(formData);
      if (!parsed.success) return { error: parsed.error.issues.map((issue) => issue.message).join(". "), fields: formValues() };
      const { contacted, last_contacted_date: lastContacted, ...values } = parsed.data;
      const assignments = contactEditFields.map((field, index) => `"${field}"=$${index + 1}`).join(", ");
      const count = contactEditFields.length;
      const result = await getDbPool().query<{ id: string }>(
        `UPDATE public.contacts SET ${assignments},
           contacted=$${count + 1},
           last_contacted_date=CASE WHEN $${count + 1} THEN COALESCE($${count + 2}::timestamptz, now()) ELSE NULL END,
           updated_by=$${count + 3}, updated_at=now()
         WHERE id=$${count + 4} AND deleted_at IS NULL RETURNING id`,
        [
          ...contactEditFields.map((field) => (field === "comment" ? sanitizeContactComment(values.comment) : values[field]) || null),
          contacted, lastContacted || null, user.id, id.data,
        ],
      );
      if (!result.rows[0]) return { error: "Contact not found.", fields: formValues() };
      savedId = result.rows[0].id;
    } else {
      const parsed = parseContactForm(formData);
      if (!parsed.success) return { error: parsed.error.issues.map((issue) => issue.message).join(". "), fields: formValues() };
      const values = { ...parsed.data, comment: sanitizeContactComment(parsed.data.comment) };
      const nullable = fields.map((field) =>
        values[field] || null,
      );
      const quoted = fields.map((field) => `"${field}"`);
      const valuesSql = fields.map((_, index) => `$${index + 1}`).join(", ");
      const result = await getDbPool().query<{ id: string }>(
        `INSERT INTO public.contacts (${quoted.join(", ")}, created_by, updated_by)
         VALUES (${valuesSql}, $${fields.length + 1}, $${fields.length + 2}) RETURNING id`,
        [...nullable, user.id, user.id],
      );
      savedId = result.rows[0].id;
    }
  } catch (error) {
    console.error("Failed to save contact:", error);
    return { error: "Unable to save contact. Please try again.", fields: formValues() };
  }
  revalidatePath("/");
  revalidatePath("/contacts");
  revalidatePath("/contacts/" + savedId);
  redirect("/contacts/" + savedId);
}

export async function deleteContact(id: string) {
  const user = await requireAdmin("contacts:write");
  const parsed = parseContactId(id);
  if (!parsed.success) return { error: "Invalid contact identifier." };
  await getDbPool().query(
    "UPDATE public.contacts SET deleted_at=now(), updated_at=now(), updated_by=$2 WHERE id=$1 AND deleted_at IS NULL",
    [parsed.data, user.id],
  );
  revalidatePath("/");
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${parsed.data}`);
  revalidatePath(`/contacts/${parsed.data}/edit`);
  return { error: null };
}

export async function setContacted(formData: FormData): Promise<void> {
  const user = await requirePermission("contacts:write");
  const parsed = parseContactId(formData.get("id"));
  if (!parsed.success) throw new Error("Invalid contact identifier.");
  const contacted = formData.get("contacted") === "true";
  const result = await getDbPool().query(
    `UPDATE public.contacts
       SET contacted=$1,
           last_contacted_date=CASE WHEN $1 THEN now() ELSE NULL END,
           updated_by=$2, updated_at=now()
     WHERE id=$3 AND deleted_at IS NULL RETURNING id`,
    [contacted, user.id, parsed.data],
  );
  if (!result.rowCount) throw new Error("Contact not found.");
  revalidatePath("/");
  revalidatePath("/contacts");
  revalidatePath("/contacts/" + parsed.data);
}

export async function saveContactComment(formData: FormData) {
  const user = await requirePermission("contacts:write");
  const id = parseContactId(formData.get("id"));
  if (!id.success) return { error: "Invalid contact identifier." };
  const comment = contactCommentSchema.safeParse(formData.get("comment"));
  if (!comment.success) return { error: "Enter a comment of 10,000 characters or fewer." };

  const result = await getDbPool().query(
    `UPDATE public.contacts
     SET comment=$1, updated_by=$2, updated_at=now()
     WHERE id=$3 AND deleted_at IS NULL RETURNING id`,
    [sanitizeContactComment(comment.data) || null, user.id, id.data],
  );
  if (!result.rowCount) return { error: "This contact is no longer available." };

  revalidatePath("/contacts");
  revalidatePath(`/contacts/${id.data}`);
  revalidatePath(`/contacts/${id.data}/edit`);
  return { error: null };
}
