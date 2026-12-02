"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { ButtonIcon } from "@/components/button-icon";
import type { ContactDropdownOptions } from "./data";
import { contactsUrl, parseContactFilters, type ContactFilters as FilterValues } from "./filter-model";

const dropdowns = [
  { field: "region", label: "Region", placeholder: "All regions" },
  { field: "type", label: "Type", placeholder: "All types" },
  { field: "status", label: "Status", placeholder: "All statuses" },
] as const;

export function ContactFilters({ filters, options }: { filters: FilterValues; options: ContactDropdownOptions }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const dateRangeActive = Boolean(filters.from || filters.to);
  const count = [filters.company || filters.search, filters.location, filters.region, filters.type,
    filters.status, filters.contacted, dateRangeActive].filter(Boolean).length;

  useEffect(() => {
    if (!open) return;
    const drawer = dialog.current;
    drawer?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      drawer?.close();
      document.body.style.overflow = overflow;
    };
  }, [open]);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    if (filters.search && fields.company.trim() === filters.search) {
      fields.q = filters.search;
      fields.company = "";
    }
    const values = parseContactFilters(fields);
    if (values.from && values.to && values.from > values.to) {
      setError("The end date must be on or after the start date.");
      return;
    }
    dialog.current?.close();
    router.push(contactsUrl(values));
  }

  return (
    <>
      <button type="button" className="crm-filters-button" aria-haspopup="dialog" onClick={() => {
        setError("");
        setOpen(true);
      }}>
        <ButtonIcon kind="filter" />Filters{count > 0 && <span className="crm-filter-count">{count}</span>}
      </button>
      {open && (
        <dialog
          ref={dialog}
          aria-labelledby="contact-filter-heading"
          className="crm-filter-drawer"
          onClose={() => setOpen(false)}
          onClick={(event) => {
            if (event.target === event.currentTarget) event.currentTarget.close();
          }}
        >
          <div className="crm-filter-heading">
            <h2 id="contact-filter-heading"><ButtonIcon kind="funnel" />Filters</h2>
            <button type="button" aria-label="Close filters" onClick={() => dialog.current?.close()}>
              <ButtonIcon kind="close" />
            </button>
          </div>
          <form method="get" action="/contacts" className="crm-filter-form" onSubmit={apply}>
            <div className="crm-filter-body">
              <label>Search by Company Name<input name="company" maxLength={100} defaultValue={filters.company || filters.search} placeholder="Company name..." /></label>
              <label>Search by Location<input name="location" maxLength={100} defaultValue={filters.location} placeholder="Location..." /></label>
              {dropdowns.map(({ field, label, placeholder }) => (
                <label key={field}>{label}
                  <select name={field} defaultValue={filters[field]}>
                    <option value="">{placeholder}</option>
                    {filters[field] && !options[field].some(({ value }) => value === filters[field]) && (
                      <option value={filters[field]}>{filters[field]}</option>
                    )}
                    {options[field].map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
              ))}
              <label>Contacted
                <select name="contacted" defaultValue={filters.contacted}>
                  <option value="">All</option><option value="yes">Yes</option><option value="no">No</option>
                </select>
              </label>
              <fieldset className="crm-filter-date-range">
                <legend>Contacted Date Range</legend>
                <label>From<input name="from" type="date" defaultValue={filters.from} onChange={() => setError("")} /></label>
                <label>To<input name="to" type="date" defaultValue={filters.to} onChange={() => setError("")} /></label>
              </fieldset>
              {error && <p className="contact-form-error" role="alert">{error}</p>}
            </div>
            <div className="crm-filter-footer">
              <button type="button" onClick={() => {
                dialog.current?.close();
                router.push("/contacts");
              }}><ButtonIcon kind="reset" />Reset</button>
              <button type="submit"><ButtonIcon kind="filter" />Apply Filters</button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
