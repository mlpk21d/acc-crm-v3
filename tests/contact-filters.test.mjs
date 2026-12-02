import assert from "node:assert/strict";
import test from "node:test";

import { contactsUrl, parseContactFilters } from "../src/features/contacts/filter-model.ts";

test("Contacts filters round-trip through pagination without carrying a page into Apply", () => {
  const filters = parseContactFilters({
    company: "  Smith & Sons  ", location: "Lexington", region: "Central",
    type: "builder", status: "Interested", contacted: "yes", from: "2026-03-08", to: "2026-03-09",
  });
  const next = new URL(contactsUrl(filters, 2), "https://example.invalid");
  assert.equal(next.searchParams.get("page"), "2");
  assert.deepEqual(parseContactFilters(Object.fromEntries(next.searchParams)), filters);
  assert.equal(new URL(contactsUrl(filters), next).searchParams.has("page"), false);
  assert.equal(contactsUrl(parseContactFilters({})), "/contacts");
});

test("Contacts filters preserve existing links and ignore malformed inputs", () => {
  assert.equal(contactsUrl(parseContactFilters({ q: "Legacy search" })), "/contacts?q=Legacy+search");
  assert.equal(parseContactFilters({ q: "legacy", company: "new" }).search, "");
  assert.equal(parseContactFilters({ region: ["a", "b"], contacted: "maybe" }).region, "");
  assert.equal(parseContactFilters({ contacted: "maybe" }).contacted, "");
  assert.equal(parseContactFilters({ from: "2026-02-29", to: "2024-02-29" }).from, "");
  assert.equal(parseContactFilters({ to: "2024-02-29" }).to, "2024-02-29");
});
