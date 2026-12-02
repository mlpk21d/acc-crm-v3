import { z } from "zod";
import { invoiceAmounts, invoiceStatuses, moneyPattern, partyFields } from "./model.ts";

const text = (max: number) => z.string().trim().max(max);
const required = (max: number, message: string) => text(max).min(1, message);
const money = z.string().regex(moneyPattern, "Enter a nonnegative amount with up to two decimal places.");
const optionalMoney = z.union([z.literal(""), money]);

export const invoicePartySchema = z.object({
  ...Object.fromEntries(partyFields.map((key) => [key, text(200)])) as Record<(typeof partyFields)[number], ReturnType<typeof text>>,
  website: z.union([z.literal(""), z.url({ protocol: /^https?$/ }).max(300)]),
  email: z.union([z.literal(""), z.email().max(200)]),
});

export const invoiceSchema = z.object({
  id: z.uuid(),
  revision: z.number().int().min(0).max(2147483646),
  projectName: required(200, "Project name is required."),
  status: z.enum(invoiceStatuses),
  invoiceDate: z.iso.date(),
  company: invoicePartySchema,
  billTo: invoicePartySchema.extend({ name: required(200, "Customer / Company Name is required.") }),
  logoId: z.uuid().nullable(),
  useDefaultLogo: z.boolean(),
  items: z.array(z.object({ description: required(1000, "Each line item needs a description."), amount: optionalMoney })).min(1).max(200),
  payments: z.array(z.object({ date: z.union([z.literal(""), z.iso.date()]), amount: money, note: text(1000) })).max(200),
  notes: text(5000),
  manualTotal: optionalMoney,
  originalAmountDue: optionalMoney,
  requestType: z.enum(["full", "percentage"]),
  percentage: optionalMoney,
  alreadyPaid: optionalMoney,
}).superRefine((draft, context) => {
  const { itemized, total } = invoiceAmounts(draft);
  if (total > 99_999_999_999_999) context.addIssue({ code: "custom", path: ["items"], message: "The invoice total is too large." });
  if (!itemized && total <= 0) context.addIssue({ code: "custom", path: ["manualTotal"], message: "Enter a manual total greater than zero." });
  if (draft.requestType === "percentage" && !(Number(draft.percentage) > 0 && Number(draft.percentage) <= 100)) {
    context.addIssue({ code: "custom", path: ["percentage"], message: "Enter a payment percentage greater than 0 and at most 100." });
  }
});
