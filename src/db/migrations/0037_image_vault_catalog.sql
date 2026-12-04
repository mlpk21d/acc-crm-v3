ALTER TABLE public.crm_users
  DROP CONSTRAINT crm_users_module_permissions_check,
  ADD CONSTRAINT crm_users_module_permissions_check CHECK (
    jsonb_typeof(module_permissions) = 'object'
    AND module_permissions - ARRAY['vendors', 'invoices', 'proposals', 'door_orders', 'files', 'image_vault', 'image_vault_publish', 'roles', 'permissions', 'settings'] = '{}'::jsonb
    AND (NOT module_permissions ? 'vendors' OR jsonb_typeof(module_permissions->'vendors') = 'boolean')
    AND (NOT module_permissions ? 'invoices' OR jsonb_typeof(module_permissions->'invoices') = 'boolean')
    AND (NOT module_permissions ? 'proposals' OR jsonb_typeof(module_permissions->'proposals') = 'boolean')
    AND (NOT module_permissions ? 'door_orders' OR jsonb_typeof(module_permissions->'door_orders') = 'boolean')
    AND (NOT module_permissions ? 'files' OR jsonb_typeof(module_permissions->'files') = 'boolean')
    AND (NOT module_permissions ? 'image_vault' OR jsonb_typeof(module_permissions->'image_vault') = 'boolean')
    AND (NOT module_permissions ? 'image_vault_publish' OR jsonb_typeof(module_permissions->'image_vault_publish') = 'boolean')
    AND (NOT module_permissions ? 'roles' OR jsonb_typeof(module_permissions->'roles') = 'boolean')
    AND (NOT module_permissions ? 'settings' OR jsonb_typeof(module_permissions->'settings') = 'boolean')
    AND (NOT module_permissions ? 'permissions' OR (role = 'admin' AND jsonb_typeof(module_permissions->'permissions') = 'boolean'))
    AND (role <> 'authenticated' OR NOT (module_permissions @> '{"roles":true}'::jsonb OR module_permissions @> '{"settings":true}'::jsonb))
  );

CREATE TABLE public.image_vault_catalog (
  image_id text PRIMARY KEY,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  builder text NOT NULL DEFAULT '',
  designer text NOT NULL DEFAULT '',
  town text NOT NULL DEFAULT '',
  instagram_handles text NOT NULL DEFAULT '',
  caption_notes text NOT NULL DEFAULT '',
  public_token uuid UNIQUE
);

CREATE INDEX image_vault_catalog_project_idx ON public.image_vault_catalog(project_id)
  WHERE project_id IS NOT NULL;
