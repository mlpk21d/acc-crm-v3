import Link from "next/link";
import { notFound } from "next/navigation";

import { ButtonIcon } from "@/components/button-icon";
import { requirePermission } from "@/features/auth/session";
import { can } from "@/features/auth/permissions";
import { contactCommentHtml } from "@/features/contacts/comment-html";
import { getContact, getContactDropdownOptions } from "@/features/contacts/data";

const display = (value: string | null) => value?.trim() || "—";

function formatContactedDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York",
  }).format(date);
}

export default async function ContactDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("contacts:read");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [contact, options] = await Promise.all([getContact(id), getContactDropdownOptions()]);
  if (!contact) notFound();
  const commentHtml = contactCommentHtml(contact.comment);
  const name = [contact.first_name, contact.last_name].filter(Boolean).join(" ") || contact.company_name || "Contact";
  const choiceLabel = (key: keyof typeof options, value: string | null) =>
    options[key].find((option) => option.value === value)?.label ?? display(value);
  const companyFields = [
    ["Company Name", display(contact.company_name)],
    ["Location", display(contact.location)],
    ["Region", choiceLabel("region", contact.region)],
    ["Type", choiceLabel("type", contact.type)],
    ["Status", choiceLabel("status", contact.status)],
  ];
  const personFields = [
    ["First Name", display(contact.first_name)],
    ["Last Name", display(contact.last_name)],
    ["Phone", contact.phone ? <a href={`tel:${contact.phone}`}>{contact.phone}</a> : "—"],
    ["Secondary Phone", contact.phone_2 ? <a href={`tel:${contact.phone_2}`}>{contact.phone_2}</a> : "—"],
    ["Email", contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : "—"],
    ["Website", display(contact.website)],
  ] as const;

  return (
    <section className="contact-view">
      <header className="profile-heading contact-view-heading">
        <div className="contact-view-actions">
          <Link href="/contacts" className="profile-button contact-view-back"><ButtonIcon kind="arrow-left" />Back to Contacts</Link>
          {can(user, "contacts:write") && (
            <Link href={`/contacts/${id}/edit`} className="profile-button profile-primary"><ButtonIcon kind="edit" />Edit Contact</Link>
          )}
        </div>
        <div className="contact-view-title">
          <h1>{name}</h1>
          {contact.company_name && contact.company_name !== name && <p>{contact.company_name}</p>}
        </div>
      </header>
      <div className="crm-form-panels contact-view-panels">
        <section className="crm-form-panel" aria-labelledby="contact-view-company">
          <h2 id="contact-view-company">Company</h2>
          <dl className="contact-view-details">
            {companyFields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </section>
        <section className="crm-form-panel" aria-labelledby="contact-view-person">
          <h2 id="contact-view-person">Person &amp; Contact</h2>
          <dl className="contact-view-details">
            {personFields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </section>
        <section className="crm-form-panel" aria-labelledby="contact-view-notes">
          <h2 id="contact-view-notes">Sales Notes</h2>
          <div id="contact-comment" className="contact-view-comments">
            <h3>Comments</h3>
            {commentHtml ? <div className="contact-comment-copy" dangerouslySetInnerHTML={{ __html: commentHtml }} /> : <p className="contact-view-empty">No comments.</p>}
          </div>
          <dl className="contact-view-details">
            <div><dt>Has Been Contacted</dt><dd><span className={`contact-view-contacted${contact.contacted ? " is-contacted" : ""}`}><ButtonIcon kind={contact.contacted ? "check" : "close"} />{contact.contacted ? "Yes" : "No"}</span></dd></div>
            <div><dt>Last Contacted</dt><dd>{formatContactedDate(contact.last_contacted_date)}</dd></div>
          </dl>
        </section>
      </div>
    </section>
  );
}
