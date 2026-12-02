import { test } from "node:test";
import assert from "node:assert/strict";
import { parseProjectCsv } from "../src/features/projects/import-csv.ts";
import { jkDiscountedCents, jkTotalCents } from "../src/features/projects/jk-model.ts";

const checklist = {
  drawing_approved: true, appliance_specs: false, ceiling_height: false,
  floor_thickness: false, hardware: false, door_styles: false, finishes: false,
};
const cabinet = {
  item: "Test cabinet", description: "Cabinet with 3\" filler", hinge_direction: "R",
  unit_price: "431.97", discounted_price: "345.58", quantity: 2, custom: false,
};
const room = {
  room_name: "Kitchen", enabled: false, door_style: "", drawer_style: "", species: "",
  finish: "", construction: "", manufacturer: "J&K", room_cost: "731.15", manufacturer_discount: "0",
  jk: { assembly_count: 2, locked: true, discount_basis_points: 2000, items: [cabinet] },
};
const project = {
  source_id: "60c4103c-4d00-48bf-a5ab-bf73d6f27d34", name: "Sample, Project",
  status: "Archived", next_step: "", project_address: "", project_designer: "",
  project_contact_name: "", project_contact_phone: "", contact_linked: "false", sample_signoff_status: "",
  order_by_date: "", official_start_date: "", install_date: "", created_date: "2026-08-19", updated_date: "2026-11-22",
  featured: "true", install_cost: "0", misc_cost: "0", drawing_cost: "0", freight: "0", doors_pulls: "0",
  margin_type: "other", custom_margin_percent: "0", notes_json: JSON.stringify("First line\nSecond line"),
  checklist_json: JSON.stringify(checklist), rooms_json: JSON.stringify([room]),
};

function csv(...rows) {
  return [Object.keys(project), ...rows.map(Object.values)]
    .map((fields) => fields.map((field) => '"' + field.replaceAll('"', '""') + '"').join(","))
    .join("\r\n");
}

test("project imports preserve disabled rooms and saved cabinet snapshots", () => {
  const [parsed] = parseProjectCsv(csv(project));
  assert.equal(parsed.name, project.name);
  assert.equal(parsed.notes, "First line\nSecond line");
  assert.deepEqual(parsed.checklist, checklist);
  assert.deepEqual(parsed.rooms, [room]);

  const price = Number(cabinet.unit_price);
  assert.equal(Math.round(jkDiscountedCents(price, 2000)), 34558);
  const item = { price, quantity: 2, legacyDiscountBasisPoints: 2000 };
  assert.equal(jkTotalCents({ assemblyCount: 2, items: [item] }), 73115);
});

test("project imports reject duplicate IDs and damaged J&K snapshots", () => {
  assert.throws(() => parseProjectCsv(csv(project, project)), /CSV line 3: Source project ID is repeated/);
  const mismatchedRoom = { ...room, manufacturer: "Mouser" };
  assert.throws(() => parseProjectCsv(csv({ ...project, rooms_json: JSON.stringify([mismatchedRoom]) })), /requires a J&K room/);
  const mismatchedPrice = { ...room, jk: { ...room.jk, items: [{ ...cabinet, discounted_price: "345.56" }] } };
  assert.throws(() => parseProjectCsv(csv({ ...project, rooms_json: JSON.stringify([mismatchedPrice]) })), /must match the saved discount/);
});
