-- Remove the retired standalone publishing override without granting broader edit access.
UPDATE public.crm_users
SET module_permissions = module_permissions - 'image_vault_publish'
WHERE module_permissions ? 'image_vault_publish';

ALTER TABLE public.crm_users
  DROP CONSTRAINT crm_users_module_permissions_check,
  ADD CONSTRAINT crm_users_module_permissions_check CHECK (
    jsonb_typeof(module_permissions) = 'object'
    AND module_permissions - ARRAY['vendors', 'invoices', 'proposals', 'door_orders', 'files', 'image_vault', 'image_vault_edit', 'roles', 'permissions', 'settings'] = '{}'::jsonb
    AND (NOT module_permissions ? 'vendors' OR jsonb_typeof(module_permissions->'vendors') = 'boolean')
    AND (NOT module_permissions ? 'invoices' OR jsonb_typeof(module_permissions->'invoices') = 'boolean')
    AND (NOT module_permissions ? 'proposals' OR jsonb_typeof(module_permissions->'proposals') = 'boolean')
    AND (NOT module_permissions ? 'door_orders' OR jsonb_typeof(module_permissions->'door_orders') = 'boolean')
    AND (NOT module_permissions ? 'files' OR jsonb_typeof(module_permissions->'files') = 'boolean')
    AND (NOT module_permissions ? 'image_vault' OR jsonb_typeof(module_permissions->'image_vault') = 'boolean')
    AND (NOT module_permissions ? 'image_vault_edit' OR jsonb_typeof(module_permissions->'image_vault_edit') = 'boolean')
    AND (NOT module_permissions ? 'roles' OR jsonb_typeof(module_permissions->'roles') = 'boolean')
    AND (NOT module_permissions ? 'settings' OR jsonb_typeof(module_permissions->'settings') = 'boolean')
    AND (NOT module_permissions ? 'permissions' OR (role = 'admin' AND jsonb_typeof(module_permissions->'permissions') = 'boolean'))
    AND (role <> 'authenticated' OR NOT (module_permissions @> '{"roles":true}'::jsonb OR module_permissions @> '{"settings":true}'::jsonb))
  );
