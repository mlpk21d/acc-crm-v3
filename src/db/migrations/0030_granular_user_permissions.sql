ALTER TABLE public.crm_users
  ADD COLUMN module_permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD CONSTRAINT crm_users_module_permissions_check CHECK (
    jsonb_typeof(module_permissions) = 'object'
    AND module_permissions - ARRAY['vendors', 'invoices', 'proposals', 'door_orders', 'files', 'roles', 'settings'] = '{}'::jsonb
    AND (NOT module_permissions ? 'vendors' OR jsonb_typeof(module_permissions->'vendors') = 'boolean')
    AND (NOT module_permissions ? 'invoices' OR jsonb_typeof(module_permissions->'invoices') = 'boolean')
    AND (NOT module_permissions ? 'proposals' OR jsonb_typeof(module_permissions->'proposals') = 'boolean')
    AND (NOT module_permissions ? 'door_orders' OR jsonb_typeof(module_permissions->'door_orders') = 'boolean')
    AND (NOT module_permissions ? 'files' OR jsonb_typeof(module_permissions->'files') = 'boolean')
    AND (NOT module_permissions ? 'roles' OR jsonb_typeof(module_permissions->'roles') = 'boolean')
    AND (NOT module_permissions ? 'settings' OR jsonb_typeof(module_permissions->'settings') = 'boolean')
    AND (role <> 'authenticated' OR NOT (module_permissions @> '{"roles":true}'::jsonb OR module_permissions @> '{"settings":true}'::jsonb))
  );

-- Vendors and Files previously followed a user's explicit Projects setting.
UPDATE public.crm_users
SET module_permissions = jsonb_build_object('vendors', perm_projects, 'files', perm_projects)
WHERE perm_projects IS NOT NULL;
