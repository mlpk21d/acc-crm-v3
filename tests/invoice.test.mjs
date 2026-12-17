import assert from "node:assert/strict";
import test from "node:test";

import { emptyParty, invoiceAmounts, invoicePdfTitle } from "../src/features/invoices/model.ts";
import { invoiceSchema } from "../src/features/invoices/validation.ts";

const draft = {
  id: "800ca4aa-d873-4441-bbac-8a4ec6496989", revision: 0,
  projectName: "Example", status: "sent", invoiceDate: "2026-12-01",
  company: { ...emptyParty, name: "Company" }, billTo: { ...emptyParty, name: "Customer" },
  logoId: null, useDefaultLogo: true, notes: "",
  items: [{ description: "Change", amount: "450" }, { description: "Final payment", amount: "3974.48" }],
  payments: [{ date: "", amount: "3974.48", note: "Initial deposit" }],
  manualTotal: "", originalAmountDue: "7948.96", alreadyPaid: "200", requestType: "full", percentage: "",
};

test("full and percentage requests preserve independent payments and reference amounts", () => {
  assert.equal(invoiceSchema.safeParse(draft).success, true);
  assert.deepEqual(invoiceAmounts(draft), { itemized: true, total: 442448, due: 442448, alreadyPaid: 20000 });
  assert.equal(invoiceAmounts({ ...draft, requestType: "percentage", percentage: "30.25" }).due, 133841);
  assert.equal(invoiceAmounts({ ...draft, items: [{ description: "Rounding", amount: "0.01" }], requestType: "percentage", percentage: "50" }).due, 1);
});

test("requires a positive manual total for unpriced lines and validates dates and percentages", () => {
  const manual = { ...draft, items: [{ description: "Work", amount: "" }] };
  assert.equal(invoiceSchema.safeParse(manual).success, false);
  assert.equal(invoiceSchema.safeParse({ ...manual, manualTotal: "10.01" }).success, true);
  assert.equal(invoiceAmounts({ ...manual, manualTotal: "10.01" }).total, 1001);
  assert.equal(invoiceSchema.safeParse({ ...draft, invoiceDate: "2026-02-29" }).success, false);
  for (const percentage of ["", "0", "100.01"]) {
    assert.equal(invoiceSchema.safeParse({ ...draft, requestType: "percentage", percentage }).success, false);
  }
});

test("invoice print title uses the ACC-project-invoice number format", () => {
  assert.equal(invoicePdfTitle("Smith Kitchen", "20261217-001"), "ACC-Smith-Kitchen-20261217-001");
  assert.equal(invoicePdfTitle("  André / Kitchen  ", "000123"), "ACC-Andre-Kitchen-000123");
  assert.equal(invoicePdfTitle(" / ", "42"), "ACC-Project-42");
});
