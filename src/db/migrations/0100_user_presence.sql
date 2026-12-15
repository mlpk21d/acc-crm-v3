-- One row per CRM user; independent of Better Auth session lifecycle.
CREATE TABLE public.user_presence (
  user_id uuid PRIMARY KEY REFERENCES public.crm_users(id) ON DELETE CASCADE,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX user_presence_last_activity_idx ON public.user_presence (last_activity_at DESC);
COMMENT ON TABLE public.user_presence IS 'Most recent meaningful authenticated UI interaction; no event history or user input stored.';
