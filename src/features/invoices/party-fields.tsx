import Image from "next/image";

import { type InvoiceParty } from "./model";

const details = [
  ["name", "Company Name"], ["contact", "Contact Name"], ["address1", "Address Line 1"], ["address2", "Address Line 2"],
  ["city", "City"], ["state", "State"], ["postal", "ZIP / Postal"], ["phone", "Phone"], ["email", "Email"], ["website", "Website"],
] as const;

export function InvoicePartyFields({ values, onChange, billing = false, settings = false }: {
  values: InvoiceParty;
  onChange: (values: InvoiceParty) => void;
  billing?: boolean;
  settings?: boolean;
}) {
  const fields = details.filter(([key]) => !billing || key !== "website");
  if (settings) fields.splice(2, 0, ...fields.splice(fields.findIndex(([key]) => key === "phone"), 1));
  return (
    <div className="invoice-party-fields">
      {fields.map(([key, label], index) => (
        <label key={key} className={(settings ? ["name", "address1", "address2"].includes(key) : index < 4) ? "invoice-field-wide" : undefined}>
          <span>{billing && key === "name" ? <>Customer / Company Name <b>*</b></> : settings && key === "postal" ? "ZIP / Postal Code" : label}</span>
          <input
            name={key}
            type={key === "email" ? "email" : key === "website" ? "url" : key === "phone" ? "tel" : "text"}
            maxLength={key === "website" ? 300 : 200}
            required={billing && key === "name"}
            value={values[key]}
            onChange={(event) => onChange({ ...values, [key]: event.currentTarget.value })}
          />
        </label>
      ))}
    </div>
  );
}

export function InvoiceLogo({ src }: { src: string | null }) {
  return src ? <Image src={src} alt="Company logo" width={100} height={44} loading="eager" unoptimized className="invoice-logo" /> : null;
}
