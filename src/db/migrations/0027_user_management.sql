ALTER TABLE public.crm_users
  DROP CONSTRAINT crm_users_role_check,
  ALTER COLUMN role SET DEFAULT 'authenticated',
  ADD CONSTRAINT crm_users_role_check CHECK (role IN ('authenticated', 'admin', 'manager', 'staff')),
  ADD COLUMN username text,
  ADD COLUMN perm_contacts boolean,
  ADD COLUMN perm_projects boolean;

COMMENT ON COLUMN public.crm_users.perm_contacts IS 'NULL retains the existing role default for Contacts.';
COMMENT ON COLUMN public.crm_users.perm_projects IS 'NULL retains the existing role default for Projects.';

CREATE INDEX crm_users_visible_created_idx
  ON public.crm_users (created_at DESC, id DESC) WHERE deleted_at IS NULL;
