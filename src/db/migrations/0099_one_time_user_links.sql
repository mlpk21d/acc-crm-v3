-- Only SHA-256 hashes are retained; the plaintext credential is never stored.
CREATE TABLE public.crm_one_time_login_links (
  token_hash text PRIMARY KEY,
  crm_user_id uuid NOT NULL REFERENCES public.crm_users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX crm_one_time_links_user_idx ON public.crm_one_time_login_links(crm_user_id);
CREATE INDEX crm_one_time_links_expiry_idx ON public.crm_one_time_login_links(expires_at);
ALTER TABLE public.crm_users
  ADD COLUMN password_reset_required boolean NOT NULL DEFAULT false;
