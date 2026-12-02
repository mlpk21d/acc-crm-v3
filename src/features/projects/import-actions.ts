"use server";

import { revalidatePath } from "next/cache";

import { can } from "@/features/auth/permissions";
import { requireAdmin } from "@/features/auth/session";
import { parseProjectCsv, projectImportMaxBytes } from "./import-csv";
import { persistImportedProjects } from "./import-data";

type ProjectImportResult = Awaited<ReturnType<typeof persistImportedProjects>> | { error: string };

export async function importProjects(_previous: ProjectImportResult | null, form: FormData): Promise<ProjectImportResult> {
  const actor = await requireAdmin("projects:write");
  const file = form.get("file");
  if (!(file instanceof File) || !/\.csv$/i.test(file.name) || !file.size || file.size > projectImportMaxBytes) {
    return { error: "Choose a nonempty CSV file, up to 5 MB." };
  }

  let projects;
  try {
    const source = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
    projects = parseProjectCsv(source);
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Unable to read the CSV file." };
  }

  let result;
  try {
    result = await persistImportedProjects(projects, actor.id, can(actor, "contacts:read"));
  } catch (error) {
    console.error("Project import failed", error instanceof Error && "code" in error ? error.code : "");
    return { error: "Unable to import the project file. No projects were added." };
  }
  revalidatePath("/");
  revalidatePath("/projects");
  if (result.statusesAdded) {
    revalidatePath("/settings");
    revalidatePath("/projects/new");
    revalidatePath("/projects/[id]/edit", "page");
  }
  return result;
}
