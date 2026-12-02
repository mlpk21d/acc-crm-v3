import assert from "node:assert/strict";
import test from "node:test";

import { contactCsvHeaders, parseContactCsv } from "../src/features/contacts/import-csv.ts";

const header = contactCsvHeaders.join(",");
const id = "e93e2df8-acfa-4d64-8de3-835d64075a0b";
const row = (values) => contactCsvHeaders.map((column) => {
  const value = values[column] ?? "";
  return '"' + value.replaceAll('"', '""') + '"';
}).join(",");

test("parses the ACC export, preserving UUIDs, multiline comments, and historical dates", () => {
  const rows = parseContactCsv(
    "\uFEFF" + header + "\r\n" +
    row({ ID: id.toUpperCase(), "Company Name": "Example, LLC", Contacted: "No",
      "Last Contacted Date": "2026-10-02T01:32:00.000Z", Comment: 'First line\nSecond "line"' }) + "\r\n" +
    row({ "Company Name": "New Example", Contacted: "Yes" }),
  );
  assert.equal(rows.length, 2);
  assert.equal(rows[0].id, id);
  assert.equal(rows[0].contacted, false);
  assert.equal(rows[0].last_contacted_date, "2026-10-02T01:32:00.000Z");
  assert.equal(rows[0].company_name, "Example, LLC");
  assert.equal(rows[0].comment, 'First line\nSecond "line"');
  assert.equal(rows[1].line, 4);
  assert.equal(rows[1].id, "");
});

test("rejects malformed, duplicate, and invalid records with the source line", () => {
  const valid = row({ ID: id, "Company Name": "Example", Contacted: "Yes" });
  assert.throws(() => parseContactCsv(header + '\n"unfinished'), /Unclosed quoted field/);
  assert.throws(() => parseContactCsv("Company Name\nExample"), /Missing required CSV headers/);
  assert.throws(() => parseContactCsv(header + "\n" + valid + "\n" + valid), /line 3: ID is repeated/);
  assert.throws(() => parseContactCsv(header + "\n" + row({ Contacted: "Yes" })), /line 2: Company Name/);
  assert.throws(() => parseContactCsv(header + "\n" + row({ "Company Name": "Example", Contacted: "Maybe" })), /line 2: Contacted/);
  assert.throws(() => parseContactCsv(header + "\n" + row({ "Company Name": "Example", Contacted: "Yes", Website: "javascript:placeholder" })), /line 2: Check the value in Website/);
});

test("imports contacts with malformed web addresses while keeping blank websites distinct", () => {
  const input = { "Company Name": "Example", Contacted: "Yes" };
  const parsed = parseContactCsv([
    header,
    row({ ...input, Website: "https://invalid example.com/locations/" }),
    row(input),
    row({ ...input, Website: "HTTPS://example.com/locations/" }),
  ].join("\n"));
  assert.deepEqual(parsed.map(({ website }) => website), [null, "", "https://example.com/locations/"]);
});
