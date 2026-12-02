ALTER TABLE public.crm_users
  DROP CONSTRAINT crm_users_role_check,
  ADD CONSTRAINT crm_users_role_check
    CHECK (role IN ('super_admin', 'admin', 'authenticated', 'manager', 'staff')),
  ADD CONSTRAINT crm_users_super_admin_access_check
    CHECK (
      role <> 'super_admin' OR (
        is_active AND deleted_at IS NULL AND perm_contacts IS NULL
        AND perm_projects IS NULL AND module_permissions = '{}'::jsonb
      )
    );

DO $$
DECLARE
  first_user public.crm_users%ROWTYPE;
BEGIN
  SELECT * INTO first_user FROM public.crm_users ORDER BY created_at, id LIMIT 1;
  IF FOUND THEN
    IF NOT first_user.is_active OR first_user.deleted_at IS NOT NULL THEN
      RAISE EXCEPTION 'The first CRM user is inactive or deleted. Verify that account before assigning Super Admin.';
    END IF;

    UPDATE public.crm_users
    SET role = 'super_admin', perm_contacts = NULL, perm_projects = NULL,
        module_permissions = '{}'::jsonb, updated_at = now()
    WHERE id = first_user.id;
  END IF;
END;
$$;

CREATE UNIQUE INDEX crm_users_one_super_admin_idx ON public.crm_users (role)
  WHERE role = 'super_admin';

CREATE FUNCTION public.protect_crm_super_admin() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM public.crm_users) THEN
      RAISE EXCEPTION 'Only the first CRM user can be Super Admin' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Super Admin cannot be deleted' USING ERRCODE = '23514';
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role OR NEW.id IS DISTINCT FROM OLD.id
     OR (OLD.auth_user_id IS NOT NULL AND NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id) THEN
    RAISE EXCEPTION 'Super Admin cannot be reassigned' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER crm_users_super_admin_insert
  BEFORE INSERT ON public.crm_users
  FOR EACH ROW WHEN (NEW.role = 'super_admin')
  EXECUTE FUNCTION public.protect_crm_super_admin();

CREATE TRIGGER crm_users_super_admin_update
  BEFORE UPDATE ON public.crm_users
  FOR EACH ROW WHEN (OLD.role = 'super_admin' OR NEW.role = 'super_admin')
  EXECUTE FUNCTION public.protect_crm_super_admin();

CREATE TRIGGER crm_users_super_admin_delete
  BEFORE DELETE ON public.crm_users
  FOR EACH ROW WHEN (OLD.role = 'super_admin')
  EXECUTE FUNCTION public.protect_crm_super_admin();
