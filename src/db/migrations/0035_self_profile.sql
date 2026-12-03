ALTER TABLE public.crm_users
  ADD COLUMN first_name text,
  ADD COLUMN last_name text;

-- Keep the CRM directory in sync at the same commit as Better Auth's verified email change.
CREATE FUNCTION public.sync_crm_profile_email() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  UPDATE public.crm_users
  SET email = NEW.email, updated_at = now()
  WHERE auth_user_id = NEW.id AND is_active AND deleted_at IS NULL;
  RETURN NEW;
END;
$$;

CREATE TRIGGER sync_crm_profile_email
  AFTER UPDATE OF email ON public."user"
  FOR EACH ROW WHEN (OLD.email IS DISTINCT FROM NEW.email)
  EXECUTE FUNCTION public.sync_crm_profile_email();
