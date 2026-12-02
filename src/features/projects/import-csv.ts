import { z } from "zod";
import { csvRecords } from "../../lib/csv-records.ts";
import { jkDiscountedCents } from "./jk-model.ts";
import { projectSchema } from "./validation.ts";

const headers = [
  "source_id", "name", "status", "next_step", "project_address", "project_designer",
  "project_contact_name", "project_contact_phone", "contact_linked", "sample_signoff_status",
  "order_by_date", "official_start_date", "install_date", "created_date", "updated_date",
  "featured", "install_cost", "misc_cost", "drawing_cost", "freight", "doors_pulls",
  "margin_type", "custom_margin_percent", "notes_json", "checklist_json", "rooms_json",
] as const;

export const projectImportMaxBytes = 5 * 1024 * 1024;

const text = (max: number) => z.string().trim().max(max);
const money = z.string().regex(/^\d{1,10}(?:\.\d{1,2})?$/, "Enter a nonnegative dollar amount with up to two decimal places.");
const percent = z.string().regex(/^\d{1,3}(?:\.\d{1,3})?$/).refine((value) => Number(value) <= 100);
const cabinet = z.strictObject({
  item: text(150).min(1), description: text(2000), hinge_direction: z.enum(["", "L", "R"]),
  unit_price: money, discounted_price: money, quantity: z.number().int().min(1).max(10000), custom: z.boolean(),
});
const jk = z.strictObject({
  assembly_count: z.number().int().min(0).max(10000),
  locked: z.boolean(),
  discount_basis_points: z.number().int().min(0).max(10000),
  items: z.array(cabinet).max(250),
}).refine(({ discount_basis_points, items }) => items.every((item) =>
  Math.round(jkDiscountedCents(Number(item.unit_price), discount_basis_points)) ===
    Math.round(Number(item.discounted_price) * 100)),
{ message: "Discounted cabinet prices must match the saved discount." });

const room = z.strictObject({
  room_name: text(200).min(1), enabled: z.boolean(),
  door_style: text(200), drawer_style: text(200), species: text(200), finish: text(200),
  construction: text(200), manufacturer: text(100), room_cost: money, manufacturer_discount: percent,
  jk: jk.optional(),
}).refine((value) => !value.jk || value.manufacturer === "J&K",
  { message: "A cabinet configuration requires a J&K room." });

const checklist = z.strictObject({
  drawing_approved: z.boolean(), appliance_specs: z.boolean(), ceiling_height: z.boolean(),
  floor_thickness: z.boolean(), hardware: z.boolean(), door_styles: z.boolean(), finishes: z.boolean(),
});

const project = projectSchema.omit({ contact_id: true, description: true }).extend({
  source_id: z.uuid(),
  contact_linked: z.enum(["true", "false"]).transform((value) => value === "true"),
  featured: z.enum(["true", "false"]).transform((value) => value === "true"),
  created_date: z.iso.date(), updated_date: z.iso.date(),
  install_cost: money, misc_cost: money, drawing_cost: money, freight: money, doors_pulls: money,
  margin_type: z.enum(["25", "35", "other"]),
  custom_margin_percent: percent.refine((value) => Number(value) < 100),
  checklist,
  rooms: z.array(room).max(100),
}).refine((row) => row.status !== "__custom__" && row.next_step !== "__custom__" &&
  (!row.contact_linked || !!row.project_contact_name), { message: "Check the status, next step, or linked contact." });
export type ProjectImportRow = z.infer<typeof project>;

export function parseProjectCsv(source: string): ProjectImportRow[] {
  const [header, ...records] = csvRecords(source, 1000, "projects");
  if (!header || !records.length) throw new Error("Choose a CSV containing at least one project.");
  const columns = header.values.map((entry) => entry.trim().toLowerCase());
  if (new Set(columns).size !== columns.length) throw new Error("CSV headers must not be repeated.");
  const missing = headers.filter((name) => !columns.includes(name));
  if (missing.length) throw new Error(`Missing required columns: ${missing.join(", ")}.`);
  const ids = new Set<string>();
  return records.map(({ values, line }) => {
    function fail(message: string): never {
      throw new Error(`CSV line ${line}: ${message}`);
    }
    if (values.length !== columns.length) fail(`Expected ${columns.length} columns, received ${values.length}.`);
    const row = Object.fromEntries(headers.map((name) => [name, values[columns.indexOf(name)].trim()]));
    function json(name: string): unknown {
      try {
        return JSON.parse(row[name]);
      } catch {
        return fail(`Invalid JSON in ${name}.`);
      }
    }
    const parsed = project.safeParse({
      ...row, source_id: row.source_id.toLowerCase(), notes: json("notes_json"),
      checklist: json("checklist_json"), rooms: json("rooms_json"),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return fail([issue.path.join(" / "), issue.message].filter(Boolean).join(" — "));
    }
    if (JSON.stringify(parsed.data).includes("\\u0000")) fail("Remove the invalid control character.");
    if (ids.has(parsed.data.source_id)) fail("Source project ID is repeated in this file.");
    ids.add(parsed.data.source_id);
    return parsed.data;
  });
}
