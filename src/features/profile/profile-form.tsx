"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { ButtonIcon } from "@/components/button-icon";
import { saveMyProfile } from "./actions";

type ProfileFields = {
  email: string; username: string | null; firstName: string; lastName: string; role: string;
};

export function ProfileForm(profile: ProfileFields) {
  const [state, action, pending] = useActionState(saveMyProfile, null);
  const [email, setEmail] = useState(profile.email);
  const [firstName, setFirstName] = useState(profile.firstName);
  const [lastName, setLastName] = useState(profile.lastName);
  const [newPassword, setNewPassword] = useState("");
  const confirmPassword = email.trim().toLowerCase() !== profile.email.toLowerCase() || !!newPassword;

  return (
    <form className="content-card profile-form" action={action}>
      <fieldset disabled={pending}>
        <div className="profile-grid">
          <label>
            <span>Email <span className="profile-required">*</span></span>
            <input name="email" type="email" autoComplete="email" maxLength={254} required value={email}
              aria-describedby="profile-email-hint" onChange={(event) => setEmail(event.target.value)} />
            <small id="profile-email-hint">Changing this sends a confirmation link to the new address.</small>
          </label>
          <label>
            Username
            <input value={profile.username || ""} placeholder="—" aria-describedby="profile-username-hint" readOnly />
            <small id="profile-username-hint">Username cannot be changed.</small>
          </label>
          <label>
            First Name
            <input name="firstName" autoComplete="given-name" maxLength={150} value={firstName} onChange={(event) => setFirstName(event.target.value)} />
          </label>
          <label>
            Last Name
            <input name="lastName" autoComplete="family-name" maxLength={150} value={lastName} onChange={(event) => setLastName(event.target.value)} />
          </label>
        </div>
        <div className="profile-form-section">
          <label>
            New Password
            <input name="newPassword" type="password" autoComplete="new-password" minLength={8} maxLength={128}
              value={newPassword} onChange={(event) => setNewPassword(event.target.value)}
              placeholder="Leave blank to keep current password" aria-describedby="profile-password-hint" />
            <small id="profile-password-hint">Minimum 8 characters</small>
          </label>
          {confirmPassword && <label>
            Current Password
            <input name="currentPassword" type="password" autoComplete="current-password" maxLength={128} required />
          </label>}
        </div>
        <div className="profile-form-section">
          <p><ButtonIcon kind="shield" /> <span>Role: {profile.role}</span></p>
          <small>Your role can only be changed by an administrator.</small>
        </div>
        {state?.emailSent && <p className="profile-notice" role="status">Check your new email address for a confirmation link.</p>}
        {state?.error && <p className="contact-form-error" role="alert">{state.error}</p>}
        <div className="profile-actions">
          <Link href="/profile" className="profile-button"><ButtonIcon kind="arrow-left" />Back to Profile</Link>
          <button type="submit" className="profile-button profile-primary" disabled={pending}>
            <ButtonIcon kind="save" />{pending ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
