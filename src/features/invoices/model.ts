export const invoiceStatuses = ["draft", "sent", "paid", "cancelled"] as const;
export const invoiceStatusLabels = { draft: "Draft", sent: "Sent", paid: "Paid", cancelled: "Cancelled" };
export type InvoiceStatus = (typeof invoiceStatuses)[number];

export const partyFields = [
  "name", "contact", "address1", "address2", "city", "state", "postal", "phone", "email", "website",
] as const;
export type InvoiceParty = Record<(typeof partyFields)[number], string>;
export const emptyParty: InvoiceParty = {
  name: "", contact: "", address1: "", address2: "", city: "", state: "", postal: "", phone: "", email: "", website: "",
};
export type InvoiceBrand = { logoId: string | null; useDefaultLogo: boolean };
export type InvoiceSettings = InvoiceBrand & { company: InvoiceParty };

export type InvoiceItem = { description: string; amount: string };
export type InvoicePayment = { date: string; amount: string; note: string };
export type InvoiceDraft = InvoiceBrand & {
  id: string;
  revision: number;
  projectName: string;
  status: InvoiceStatus;
  invoiceDate: string;
  company: InvoiceParty;
  billTo: InvoiceParty;
  items: InvoiceItem[];
  payments: InvoicePayment[];
  notes: string;
  manualTotal: string;
  originalAmountDue: string;
  requestType: "full" | "percentage";
  percentage: string;
  alreadyPaid: string;
};
export type Invoice = InvoiceDraft & { number: string; updatedAt: Date };

export const moneyPattern = /^(?:\d{1,10}(?:\.\d{0,2})?|\.\d{1,2})$/;
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const calendarDate = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", dateStyle: "medium" });
const easternDate = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "medium" });

function cents(value: string) {
  if (!moneyPattern.test(value)) return 0;
  const [whole, fractional = ""] = value.split(".");
  return Number(whole) * 100 + Number(fractional.padEnd(2, "0"));
}

export function invoiceAmounts(draft: Pick<InvoiceDraft, "items" | "manualTotal" | "requestType" | "percentage" | "alreadyPaid">) {
  const itemized = draft.items.some(({ amount }) => amount !== "");
  const total = itemized ? draft.items.reduce((sum, item) => sum + cents(item.amount), 0) : cents(draft.manualTotal);
  const percentage = Math.min(cents(draft.percentage), 10000);
  const due = draft.requestType === "percentage"
    ? Number((BigInt(total) * BigInt(percentage) + 5000n) / 10000n)
    : total;
  return { itemized, total, due, alreadyPaid: cents(draft.alreadyPaid) };
}

export function formatMoney(amountInCents: number) { return currency.format(amountInCents / 100); }
export function invoiceMoney(amount: string) { return formatMoney(cents(amount)); }
export function amountDecimal(amountInCents: number) { return (amountInCents / 100).toFixed(2); }
export function formatInvoiceDate(date: string) { return calendarDate.format(new Date(date + "T00:00:00Z")); }
export function formatInvoiceUpdated(date: Date) { return easternDate.format(date); }
export function invoiceToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts();
  const part = (name: string) => parts.find(({ type }) => type === name)?.value;
  return [part("year"), part("month"), part("day")].join("-");
}
/** Browser print title (without the .pdf extension added by Save as PDF). */
export function invoicePdfTitle(projectName: string, invoiceNumber: string) {
  const safePart = (value: string, maxLength: number, fallback: string) =>
    value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "").slice(0, maxLength).replace(/-+$/g, "") || fallback;
  return `ACC-${safePart(projectName, 100, "Project")}-${safePart(invoiceNumber, 100, "Invoice")}`;
}

export function invoiceLogo({ logoId, useDefaultLogo }: InvoiceBrand) {
  return logoId ? `/api/invoices/logo/${logoId}` : useDefaultLogo ? "/images/acc-logo.svg" : null;
}
