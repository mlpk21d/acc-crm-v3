"use client";
import { ButtonIcon } from "@/components/button-icon";

import Link from "next/link";
import { useActionState, useState, useSyncExternalStore } from "react";
import { saveContact, type ContactFormState } from "@/features/contacts/actions";
import type { Contact, ContactDropdownOptions } from "@/features/contacts/data";

import { ContactCommentEditor } from "./contact-comment-editor";

const initialState: ContactFormState = { error: null, fields: {} };
const subscribeToBrowser = () => () => {};

function dateTimeInputValue(value: string, browser: boolean) {
  if (!value) return "";
  const date = new Date(value);
  const offset = browser ? date.getTimezoneOffset() * 60_000 : 0;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function ContactForm({ contact, options, commentHtml = "" }: { contact?: Contact; options: ContactDropdownOptions; commentHtml?: string }) {
  const [state, action, pending] = useActionState(saveContact, initialState);
  const [contacted, setContacted] = useState(contact?.contacted ?? false);
  const [lastContacted, setLastContacted] = useState(
    contact?.last_contacted_date ? new Date(contact.last_contacted_date).toISOString() : "",
  );
  const browser = useSyncExternalStore(subscribeToBrowser, () => true, () => false);
  const value = (key: keyof Contact) =>
    state.error && key in state.fields
      ? state.fields[key]
      : String(contact?.[key] ?? (key === "country_code" ? "US" : ""));

  const input = (key: keyof Contact, label: string, maxLength: number, type = "text", placeholder?: string) => (
    <label key={key}>{label}
      <input
        name={key}
        type={type}
        maxLength={maxLength}
        placeholder={placeholder}
        defaultValue={value(key)}
        key={key + value(key)}
        required={key === "country_code"}
      />
    </label>
  );

  const choice = (name: "type" | "region" | "status", title: string) => {
    const current = value(name);
    const choices = options[name];
    return <label key={name}>{title}
      <select name={name} key={name + current} defaultValue={current} onChange={contact && name === "status" ? () => setContacted(true) : undefined}>
        <option value="">Select...</option>
        {choices.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        {current && !choices.some(option => option.value === current) && <option value={current}>{current} (inactive)</option>}
      </select>
    </label>;
  };

  return (
    <form action={action} className={contact ? "contact-form contact-form--edit" : "contact-form"}>
      {contact && <input type="hidden" name="id" value={contact.id} />}
      {!contact && <input type="hidden" name="contact_type" value="business" />}
      {state.error && <p className="contact-form-error" role="alert">{state.error}</p>}
      <div className="crm-form-panels">
        <section className="crm-form-panel" aria-labelledby="company-heading">
          <h2 id="company-heading">Company</h2>
          {input("company_name", "Company Name", 200)}
          {!contact && choice("type", "Type")}
          {input("location", "Location", 200)}
          {choice("region", "Region")}
          {contact && choice("type", "Type")}
          {choice("status", "Status")}
          {!contact && (
            <>
              {input("address_line_1", "Address Line 1", 200)}
              {input("address_line_2", "Address Line 2", 200)}
              {input("city", "City", 100)}
              {input("state_region", "State / Region", 100)}
              {input("postal_code", "Postal Code", 30)}
              {input("country_code", "Country Code", 2)}
            </>
          )}
        </section>

        <section className="crm-form-panel" aria-labelledby="person-heading">
          <h2 id="person-heading">Person &amp; Contact</h2>
          {input("first_name", "First Name", 150)}
          {input("last_name", "Last Name", 150)}
          {input("phone", "Phone", 50, "tel")}
          {!contact && input("mobile_phone", "Mobile Phone", 50, "tel")}
          {input("phone_2", "Secondary Phone", 50, "tel")}
          {input("email", "Email", 254, "email")}
          {input("website", "Website", 200, "url", contact ? "https://" : undefined)}
        </section>

        <section className="crm-form-panel crm-form-panel--notes" aria-labelledby="notes-heading">
          <h2 id="notes-heading">Sales Notes</h2>
          {!contact && (
            <label>Notes
              <textarea name="notes" rows={8} maxLength={10000} key={value("notes")} defaultValue={value("notes")} />
            </label>
          )}
          <div className="contact-comment-field">
            <span>Comments</span>
            <ContactCommentEditor id="contact-comment" initialHtml={commentHtml} placeholder={contact ? "Add notes about this contact..." : undefined} />
          </div>
          {contact && (
            <div className="contact-edit-contacted">
              <input type="hidden" name="contacted" value={String(contacted)} />
              <input type="hidden" name="last_contacted_date" value={contacted ? lastContacted : ""} />
              <div className="contact-edit-switch">
                <button id="contact-edit-contacted" className="contact-toggle" type="button" role="switch"
                  aria-checked={contacted} aria-labelledby="contact-edit-contacted-label"
                  onClick={() => setContacted(!contacted)}>
                  <span aria-hidden="true" />
                </button>
                <label id="contact-edit-contacted-label" htmlFor="contact-edit-contacted">Has Been Contacted</label>
              </div>
              {contacted && (
                <label>Last Contacted
                  <input
                    type="datetime-local"
                    value={dateTimeInputValue(lastContacted, browser)}
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setLastContacted(value ? new Date(value).toISOString() : "");
                    }}
                  />
                </label>
              )}
            </div>
          )}
          <div className="contact-actions">
            <button type="submit" disabled={pending}><ButtonIcon kind="save" />{pending ? "Saving…" : contact ? "Save Changes" : "Create Contact"}</button>
            <Link href="/contacts"><ButtonIcon kind="close" />Cancel</Link>
          </div>
        </section>
      </div>
    </form>
  );
}
