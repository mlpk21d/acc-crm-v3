import Link from "next/link";

import { ButtonIcon } from "@/components/button-icon";
import { can } from "@/features/auth/permissions";
import { requireCrmUser } from "@/features/auth/session";
import { isAdministrator } from "@/features/auth/permissions";
import { OnlineUsersWidget } from "@/features/presence/presence-ui";
import { getContactMetrics, getProjectWidgets } from "@/features/dashboard/data";

const leadCards = [
  { metric: "total", label: "Total Leads", icon: "people", tone: "blue" },
  { metric: "contacted", label: "Leads Contacted", icon: "phone-call", tone: "green" },
  { metric: "interested", label: "Interested", icon: "thumbs-up", tone: "teal" },
  { metric: "followUp", label: "Follow-Up", icon: "reset", tone: "amber" },
  { metric: "voicemail", label: "No Answer", icon: "phone-off", tone: "rose" },
  { metric: "clients", label: "Total Clients", icon: "phone", tone: "dark" },
] as const;

const lastEdited = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York",
});

export default async function DashboardPage() {
  const user = await requireCrmUser();
  const contactsWritable = can(user, "contacts:write");
  const projectsWritable = can(user, "projects:write");
  const [contacts, projects] = await Promise.all([
    can(user, "contacts:read") ? getContactMetrics() : null,
    can(user, "projects:read") ? getProjectWidgets() : null,
  ]);
  const hasQuickActions = contactsWritable || projectsWritable;

  return (
    <section className="crm-dashboard">
      <div className="page-heading">
        <div><h1>Dashboard</h1><p>Overview of your CRM activity</p></div>
      </div>

      {contacts && (
        <dl className="dashboard-leads" aria-label="Lead metrics">
          {leadCards.map(({ metric, label, icon, tone }) => (
            <div className="content-card dashboard-lead" key={metric}>
              <span className={`dashboard-icon dashboard-icon--${tone}`}><ButtonIcon kind={icon} /></span>
              <dt>{label}</dt>
              <dd>{contacts[metric]}</dd>
            </div>
          ))}
        </dl>
      )}

      {(projects || hasQuickActions) && (
        <div className={`dashboard-overview${projects && hasQuickActions ? " dashboard-overview--split" : ""}`}>
          {projects && (
            <section className="content-card dashboard-panel">
              <header>
                <h2><ButtonIcon kind="project-folder" />Projects</h2>
                <Link href="/projects" className="dashboard-view-all" aria-label="View all projects">View all <ButtonIcon kind="arrow-right" /></Link>
              </header>
              <div className="dashboard-project-total">
                <span className="dashboard-icon"><ButtonIcon kind="project-folder" /></span>
                <div><strong>{projects.total}</strong><span>Total Projects</span></div>
              </div>
            </section>
          )}
          {hasQuickActions && (
            <section className="content-card dashboard-panel">
              <header><h2><ButtonIcon kind="activity" />Quick Actions</h2></header>
              <div className="dashboard-quick-actions">
                {contactsWritable && <Link href="/contacts/new">New Contact <ButtonIcon kind="arrow-right" /></Link>}
                {projectsWritable && <Link href="/projects/new">New Project <ButtonIcon kind="arrow-right" /></Link>}
              </div>
            </section>
          )}
        </div>
      )}

      {isAdministrator(user.role) && <OnlineUsersWidget />}

      {projects && (
        <section className="content-card dashboard-panel dashboard-featured">
          <header>
            <h2><ButtonIcon kind="star" fill="currentColor" />Featured Projects</h2>
            <Link href="/projects" className="dashboard-view-all" aria-label="View all projects from Featured Projects">View all <ButtonIcon kind="arrow-right" /></Link>
          </header>
          {projects.featured.length > 0 ? (
            <div className="dashboard-featured-table">
              <table className="contact-table">
                <thead><tr>
                  <th>Project Name</th><th>Current Status</th><th>Next Step</th><th>Last Edited</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {projects.featured.map((project) => {
                    const href = `/projects/${project.id}`;
                    const color = project.status_color && /^#[0-9a-f]{6}$/i.test(project.status_color)
                      ? `${project.status_color}33` : undefined;
                    return (
                      <tr key={project.id}>
                        <td><Link href={href}>{project.name}</Link></td>
                        <td><span className="dashboard-status" style={{ backgroundColor: color }}>{project.status_label.replaceAll("_", " ")}</span></td>
                        <td>{project.next_step || "—"}</td>
                        <td><time dateTime={project.updated_at.toISOString()}>{lastEdited.format(project.updated_at)}</time></td>
                        <td>
                          <div className="contact-list-row-actions">
                            <Link href={href} className="contact-list-icon" aria-label={`View ${project.name}`} title="View project"><ButtonIcon kind="eye" /></Link>
                            {projectsWritable && <Link href={`${href}/edit`} className="contact-list-icon" aria-label={`Edit ${project.name}`} title="Edit project"><ButtonIcon kind="edit" /></Link>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="dashboard-empty">No featured projects yet.</p>}
        </section>
      )}
    </section>
  );
}
