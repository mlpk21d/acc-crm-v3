import { isAdministrator } from "@/features/auth/permissions";
import Link from "next/link";
import { ButtonIcon } from "@/components/button-icon";
import { notFound } from "next/navigation";
import { requirePermission } from "@/features/auth/session";
import { contactCommentHtml } from "@/features/contacts/comment-html";
import { ContactForm } from "@/features/contacts/contact-form";
import { getContact, getContactDropdownOptions } from "@/features/contacts/data";

export default async function EditContactPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("contacts:write");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [contact, options] = await Promise.all([getContact(id), getContactDropdownOptions()]);
  if (!contact) notFound();
  return (
    <section>
      <div className="page-heading contact-edit-heading">
        <div>
          <Link href="/contacts" className="contact-edit-back"><ButtonIcon kind="arrow-left" />Back</Link>
          <h1>Edit Contact</h1>
        </div>
      </div>
      <ContactForm key={contact.id} contact={contact} options={options} canDelete={isAdministrator(user.role)} commentHtml={contactCommentHtml(contact.comment)} />
    </section>
  );
}
