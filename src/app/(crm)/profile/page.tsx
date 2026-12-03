import Link from "next/link";

import { ButtonIcon } from "@/components/button-icon";
import { crmRoleLabels } from "@/features/auth/permissions";
import { getMyProfile } from "@/features/profile/data";

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; email?: string; error?: string }>;
}) {
  const profile = await getMyProfile();
  const query = await searchParams;
  const role = crmRoleLabels[profile.role];
  const notice = query.error ? "The email confirmation could not be completed. Request a new confirmation link."
    : query.email === "confirmed" ? "Your email address has been confirmed."
    : query.email === "requested" ? "Check your new email address for a confirmation link."
    : query.saved === "1" ? "Profile saved." : null;
  const memberSince = new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York",
  }).format(profile.createdAt);

  return (
    <section className="profile-page">
      <header className="profile-heading">
        <div>
          <Link href="/" className="profile-button profile-back"><ButtonIcon kind="arrow-left" />Dashboard</Link>
          <h1>My Profile</h1>
        </div>
        <Link href="/profile/edit" className="profile-button profile-primary"><ButtonIcon kind="edit" />Edit Profile</Link>
      </header>
      {notice && <p className={query.error ? "contact-form-error" : "profile-notice"} role={query.error ? "alert" : "status"}>{notice}</p>}
      <article className="content-card">
        <div className="profile-identity">
          <span className="profile-avatar"><ButtonIcon kind="user" width={32} height={32} /></span>
          <div>
            <h2>{profile.name}</h2>
            {profile.username && <p>@{profile.username}</p>}
            <span className="profile-role">{role}</span>
          </div>
        </div>
        <dl className="profile-grid profile-details">
          <div><dt>Username</dt><dd>{profile.username || "—"}</dd></div>
          <div><dt>Email</dt><dd>{profile.email}</dd></div>
          <div><dt>First Name</dt><dd>{profile.firstName || "—"}</dd></div>
          <div><dt>Last Name</dt><dd>{profile.lastName || "—"}</dd></div>
          <div><dt>Role</dt><dd><span className="profile-role"><ButtonIcon kind="shield" />{role}</span></dd></div>
          <div><dt>Member Since</dt><dd>{memberSince}</dd></div>
        </dl>
      </article>
    </section>
  );
}
