import { z } from "zod";

export const contactFields = [
  "contact_type", "first_name", "last_name", "company_name", "email",
  "phone", "mobile_phone", "address_line_1", "address_line_2", "city",
  "state_region", "postal_code", "country_code", "notes",
  "region", "type", "location", "phone_2", "website", "status", "comment",
] as const;

export const contactCommentSchema = z.string().trim().max(10000);

const contactFieldSchema = z.object({
  contact_type: z.enum(["person", "business"]),
  first_name: z.string().trim().max(150),
  last_name: z.string().trim().max(150),
  company_name: z.string().trim().max(200),
  email: z.union([z.email(), z.literal("")]),
  phone: z.string().trim().max(50),
  mobile_phone: z.string().trim().max(50),
  address_line_1: z.string().trim().max(200),
  address_line_2: z.string().trim().max(200),
  city: z.string().trim().max(100),
  state_region: z.string().trim().max(100),
  postal_code: z.string().trim().max(30),
  country_code: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  notes: z.string().trim().max(10000),
  region: z.string().trim().max(100),
  type: z.string().trim().max(100),
  location: z.string().trim().max(200),
  phone_2: z.string().trim().max(50),
  website: z.union([z.url().refine((value) => value.startsWith("https://") || value.startsWith("http://")), z.literal("")]),
  status: z.string().trim().max(100),
  comment: contactCommentSchema,
});

const hasContactName = (value: { first_name: string; last_name: string; company_name: string }) =>
  Boolean(value.first_name || value.last_name || value.company_name);
const nameError = { message: "A first name, last name, or company is required.", path: ["first_name"] };

export const contactSchema = contactFieldSchema.refine(hasContactName, nameError);

const contactEditFieldSchema = contactFieldSchema.pick({
  company_name: true, location: true, region: true, type: true, status: true,
  first_name: true, last_name: true, phone: true, phone_2: true, email: true,
  website: true, comment: true,
});
export const contactEditFields = Object.keys(contactEditFieldSchema.shape) as (keyof typeof contactEditFieldSchema.shape)[];
const contactEditSchema = contactEditFieldSchema.extend({
  contacted: z.enum(["true", "false"]).transform((value) => value === "true"),
  last_contacted_date: z.union([z.iso.datetime(), z.literal("")]),
}).refine(hasContactName, nameError);

export function parseContactEditForm(formData: FormData) {
  return contactEditSchema.safeParse({
    ...Object.fromEntries(contactEditFields.map((field) => [field, formData.get(field)])),
    contacted: formData.get("contacted"),
    last_contacted_date: formData.get("last_contacted_date") ?? "",
  });
}

export function parseContactForm(formData: FormData) {
  const values = Object.fromEntries(
    contactFields.map((field) => [field, formData.get(field) ?? (["region", "type", "location", "phone_2", "website", "status", "comment"].includes(field) ? "" : null)]),
  );
  return contactSchema.safeParse(values);
}

export function parseContactId(value: FormDataEntryValue | null) {
  return typeof value === "string" ? z.uuid().safeParse(value) : { success: false as const };
}
