import Link from "next/link";

import { ButtonIcon } from "@/components/button-icon";
import { requireAdmin } from "@/features/auth/session";
import { ProjectImporter } from "@/features/projects/project-importer";

export default async function ProjectImportPage() {
  await requireAdmin("projects:write");
  return (
    <section className="crm-project-page">
      <div className="page-heading crm-project-heading">
        <div>
          <Link href="/projects" className="project-list-button"><ButtonIcon kind="back" />Back to Projects</Link>
          <h1>Import Projects</h1>
        </div>
      </div>
      <ProjectImporter />
    </section>
  );
}
