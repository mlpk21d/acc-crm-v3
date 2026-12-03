import { ButtonIcon } from "@/components/button-icon";
import Link from "next/link";
import type { CSSProperties } from "react";
import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { setContacted } from "@/features/contacts/actions";
import { contactCommentHtml } from "@/features/contacts/comment-html";
import { ContactCommentModal } from "@/features/contacts/contact-comment-modal";
import { ContactFilters } from "@/features/contacts/contact-filters";
import { getContactFilterOptions, listContacts } from "@/features/contacts/data";
import { contactsUrl, parseContactFilters, type ContactFilters as FilterValues } from "@/features/contacts/filter-model";

import { contactStatusColor, contactStatusNeedsLightText } from "@/features/contacts/status-color";

type Search = Record<string, string | string[] | undefined>;

export default async function ContactsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requirePermission("contacts:read");
  const params = await searchParams;
  const filters = parseContactFilters(params);
  const requestedPage = Math.max(1, Math.min(10000, Number.parseInt(String(params.page ?? "1"), 10) || 1));
  const [{ rows, total, page, pageCount }, options] = await Promise.all([
    listContacts(filters, requestedPage),
    getContactFilterOptions(),
  ]);
  const canEdit = can(user, "contacts:write");
  const optionLabel = (key: keyof typeof options) =>
    options[key].find(({ value }) => value === filters[key])?.label ?? filters[key];
  const contactedDate = [filters.from && `From ${filters.from}`, filters.to && `${filters.from ? "to" : "To"} ${filters.to}`].filter(Boolean).join(" ");
  const filterChips = ([
    { label: "Company", value: filters.company || filters.search, clear: { company: "", search: "" } },
    { label: "Location", value: filters.location, clear: { location: "" } },
    { label: "Region", value: optionLabel("region"), clear: { region: "" } },
    { label: "Type", value: optionLabel("type"), clear: { type: "" } },
    { label: "Status", value: optionLabel("status"), clear: { status: "" } },
    { label: "Contacted", value: filters.contacted && (filters.contacted === "yes" ? "Yes" : "No"), clear: { contacted: "" } },
    { label: "Contacted date", value: contactedDate, clear: { from: "", to: "" } },
  ] satisfies { label: string; value: string; clear: Partial<FilterValues> }[]).filter(({ value }) => value);

  return (
    <section>
      <div className="page-heading">
        <div><h1>Contacts</h1><p aria-live="polite">{total} total {total === 1 ? "contact" : "contacts"}</p></div>
        <div className="crm-heading-actions"><ContactFilters filters={filters} options={options} count={filterChips.length} />{canEdit && <Link className="crm-create-contact" href="/contacts/new"><ButtonIcon kind="add" />New Contact</Link>}</div>
      </div>
      {filterChips.length > 0 && (
        <nav className="contact-active-filters" aria-label="Active contact filters">
          {filterChips.map(({ label, value, clear }) => (
            <span className="contact-filter-chip" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
              <Link href={contactsUrl({ ...filters, ...clear })} aria-label={`Clear ${label} filter: ${value}`}>
                <ButtonIcon kind="close" />
              </Link>
            </span>
          ))}
          <Link className="contact-clear-filters" href="/contacts"><ButtonIcon kind="reset" />Clear all</Link>
        </nav>
      )}
      <div className="content-card contact-list-card">
        <table className="contact-table">
          <thead><tr><th>Company</th><th>Contact</th><th>Phone</th><th>Region</th><th>Location</th><th>Status</th><th className="contact-list-control">Contacted</th><th className="contact-list-control">Comment</th><th className="contact-list-control">Actions</th></tr></thead>
          <tbody>
            {rows.map((contact) => {
              const color = contactStatusColor(contact.status, contact.status_label, contact.status_color);
              return <tr
                key={contact.id}
                className={color && contactStatusNeedsLightText(color) ? "contact-list-dark-row" : undefined}
                style={color ? { "--contact-row-color": color } as CSSProperties : undefined}
              >
                <td><strong>{contact.company_name || "—"}</strong></td>
                <td>{[contact.first_name, contact.last_name].filter(Boolean).join(" ") || "—"}</td>
                <td>{contact.phone ? <a className="contact-list-phone" href={`tel:${contact.phone}`}>{contact.phone}</a> : "—"}</td>
                <td>{contact.region || "—"}</td>
                <td>{contact.location || "—"}</td>
                <td className="contact-list-status">{contact.status_label || "—"}</td>
                <td className="contact-list-control">
                  {canEdit ? (
                    <form action={setContacted}>
                      <input type="hidden" name="id" value={contact.id} />
                      <input type="hidden" name="contacted" value={String(!contact.contacted)} />
                      <button className="contact-toggle" type="submit" role="switch" aria-label="Contacted" aria-checked={contact.contacted} title={contact.contacted ? "Mark as not contacted" : "Mark as contacted"}>
                        <span aria-hidden="true" />
                      </button>
                    </form>
                  ) : (
                    <button className="contact-toggle" type="button" role="switch" aria-label="Contacted" aria-checked={contact.contacted} disabled>
                      <span aria-hidden="true" />
                    </button>
                  )}
                </td>
                <td className="contact-list-control">
                  <ContactCommentModal contactId={contact.id} commentHtml={contactCommentHtml(contact.comment)} canEdit={canEdit} />
                </td>
                <td className="contact-list-control">
                  <div className="contact-list-row-actions">
                    <Link className="contact-list-icon" href={`/contacts/${contact.id}`} aria-label="View contact" title="View"><ButtonIcon kind="eye" /></Link>
                    {canEdit && <Link className="contact-list-icon" href={`/contacts/${contact.id}/edit`} aria-label="Edit contact" title="Edit"><ButtonIcon kind="edit" /></Link>}
                  </div>
                </td>
              </tr>;
            })}
          </tbody>
        </table>
        {rows.length === 0 && <p className="contact-empty">No contacts found.</p>}
      </div>
      {total > 0 && (
        <nav className="contact-actions contact-list-pagination" aria-label="Contacts pagination">
          <span>Page {page} of {pageCount} · {total} {total === 1 ? "contact" : "contacts"}</span>
          <div>
            {page > 1
              ? <Link href={contactsUrl(filters, page - 1)}><ButtonIcon kind="back" />Previous</Link>
              : <button type="button" disabled><ButtonIcon kind="back" />Previous</button>}
            {page < pageCount
              ? <Link href={contactsUrl(filters, page + 1)}>Next<ButtonIcon kind="back" className="contact-page-next" /></Link>
              : <button type="button" disabled>Next<ButtonIcon kind="back" className="contact-page-next" /></button>}
          </div>
        </nav>
      )}
    </section>
  );
}
