import Link from "next/link";

import { ButtonIcon } from "@/components/button-icon";
import { crmRoleLabels } from "@/features/auth/permissions";
import { getMyProfile } from "@/features/profile/data";
import { ProfileForm } from "@/features/profile/profile-form";

export default async function EditProfilePage() {
  const { firstName, lastName, email, username, role } = await getMyProfile();
  return (
    <section className="profile-page">
      <header className="profile-heading">
        <div>
          <Link href="/profile" className="profile-button profile-back"><ButtonIcon kind="arrow-left" />Back</Link>
          <h1>Edit Profile</h1>
        </div>
      </header>
      <ProfileForm firstName={firstName} lastName={lastName} email={email} username={username} role={crmRoleLabels[role]} />
    </section>
  );
}
