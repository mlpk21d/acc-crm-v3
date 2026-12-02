import { can } from "@/features/auth/permissions";
import { requirePermission } from "@/features/auth/session";
import { contactChoices, projectStatusOptions } from "@/features/projects/data";
import { ProjectForm } from "@/features/projects/project-form";
import { manufacturerChoices } from "@/features/projects/rooms-data";
import { NewProjectRooms } from "@/features/projects/new-project-rooms";
import { NewProjectFinancialFields } from "@/features/projects/new-project-financial-fields";
export default async function NewProject() {
  const user=await requirePermission("projects:write");
  return <section><div className="page-heading"><h1>New project</h1></div><ProjectForm contacts={can(user, "contacts:read") ? await contactChoices() : undefined} statuses={await projectStatusOptions()} financialPanel={can(user,"projects:financials")?<NewProjectFinancialFields/>:undefined} initialRoomsPanel={<NewProjectRooms manufacturers={await manufacturerChoices()} isAdmin={can(user,"projects:financials")}/>}/></section>;
}
