CREATE TABLE public.crm_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  email text CHECK (email IS NULL OR email = lower(trim(email)) AND email <> ''),
  created_by uuid NOT NULL REFERENCES public.crm_users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
  used_at timestamptz,
  revoked_at timestamptz,
  CHECK (used_at IS NULL OR revoked_at IS NULL)
);

CREATE INDEX crm_invitations_created_idx ON public.crm_invitations (created_at DESC, id DESC);
