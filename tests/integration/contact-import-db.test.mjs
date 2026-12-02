import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

import { Pool } from "pg";
import { importContactRows } from "../../src/features/contacts/import-data.ts";

test("contact import creates missing dropdown options once and reuses existing values and labels", async () => {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for database integration tests.");

  const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  const client = await pool.connect();
  const actor = randomUUID();
  const type = "Imported Type " + actor;
  const statusLabel = "Legacy Status " + actor;
  const statusValue = "legacy_status_" + actor;
  const region = "Imported Region " + actor;
  const newStatus = "New Status " + actor;
  const shared = {
    company_name: "Import test",
    location: "", phone: "", phone_2: "", email: "", website: "",
    contacted: false, last_contacted_date: "", comment: "",
  };
  const input = [
    { ...shared, id: randomUUID(), line: 2, type, status: statusLabel.toUpperCase(), region },
    { ...shared, id: randomUUID(), line: 3, type: type.toLowerCase(), status: newStatus, region: "" },
  ];

  try {
    await client.query("BEGIN");
    await client.query(
      "INSERT INTO public.crm_users (id, display_name, email, role) VALUES ($1, 'Import tester', $2, 'admin')",
      [actor, actor + "@example.invalid"],
    );
    await client.query(`
      INSERT INTO public.crm_settings_options (category, value, label, color, active)
      VALUES ('status', $1, $2, '#123456', false)
    `, [statusValue, statusLabel]);
    for (let run = 0; run < 2; run++) {
      assert.deepEqual(await importContactRows(client, actor, input), { count: 2, conflictLine: null });
    }

    const { rows: contacts } = await client.query(
      "SELECT type, status, region FROM public.contacts WHERE created_by = $1 ORDER BY region NULLS LAST",
      [actor],
    );
    assert.deepEqual(contacts, [
      { type, status: statusValue, region },
      { type, status: newStatus, region: null },
    ]);
    const { rows: options } = await client.query(`
      SELECT category, value, label, color, active FROM public.crm_settings_options
      WHERE value ILIKE $1 ORDER BY category, active
    `, ["%" + actor]);
    assert.deepEqual(options, [
      { category: "region", value: region, label: region, color: null, active: true },
      { category: "status", value: statusValue, label: statusLabel, color: "#123456", active: false },
      { category: "status", value: newStatus, label: newStatus, color: "#e5e7eb", active: true },
      { category: "type", value: type, label: type, color: null, active: true },
    ]);
  } finally {
    try {
      await client.query("ROLLBACK");
    } finally {
      client.release();
      await pool.end();
    }
  }
});
