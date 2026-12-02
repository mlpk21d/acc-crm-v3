import assert from "node:assert/strict";
import test from "node:test";

import { parseInvoiceCsv } from "../src/features/invoices/import-csv.ts";
import { emptyParty } from "../src/features/invoices/model.ts";

const fields = "invoice_number,source_id,invoice_date,updated_date,status,project_name,invoice_total,manual_total,original_amount_due,request_type,request_percentage,amount_already_paid,company_json,bill_to_json,items_json,payments_json,notes_json,logo";
const row = [
  "26082117115601", "800ca4aa-d873-4441-bbac-8a4ec6496989", "2026-08-21", "2026-08-24", "sent",
  "Fixture Project", "10.01", "10.01", "40.00", "percentage", "50", "4",
  JSON.stringify({ ...emptyParty, name: "Fixture Company" }), JSON.stringify({ ...emptyParty, name: "Fixture Customer" }),
  JSON.stringify([{ description: "Cabinets", amount: "" }]),
  JSON.stringify([{ date: "", amount: "4", note: "Deposit" }]),
  JSON.stringify("Notes with a comma, \"quotes\", and\na second line"), "default",
];
const encode = (values) => values.map((value) => '"' + value.replaceAll('"', '""') + '"').join(",");

test("legacy invoice CSV preserves original numbers, manual totals, payments and notes", () => {
  const [invoice] = parseInvoiceCsv(fields + "\r\n" + encode(row));
  assert.equal(invoice.number, row[0]);
  assert.equal(invoice.updatedDate, "2026-08-24");
  assert.equal(invoice.draft.manualTotal, "10.01");
  assert.deepEqual(invoice.draft.payments, [{ date: "", amount: "4", note: "Deposit" }]);
  assert.equal(invoice.draft.notes, JSON.parse(row[16]));
});

test("legacy invoice CSV rejects duplicate numbers and unreconciled totals", () => {
  const mismatched = [...row];
  mismatched[6] = "11.01";
  assert.throws(() => parseInvoiceCsv(fields + "\n" + encode(mismatched)), /CSV line 2: Invoice total does not match/);
  assert.throws(() => parseInvoiceCsv([fields, encode(row), encode(row)].join("\n")), /CSV line 3: Invoice number is repeated/);
});
