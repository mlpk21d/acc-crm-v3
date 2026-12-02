CREATE TABLE public.invoice_logos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image bytea NOT NULL CHECK (octet_length(image) BETWEEN 1 AND 2097152)
);

CREATE TABLE public.invoice_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  company jsonb NOT NULL DEFAULT '{"name":"ACC Custom Cabinetry"}',
  logo_id uuid REFERENCES public.invoice_logos(id),
  use_default_logo boolean NOT NULL DEFAULT true
);

INSERT INTO public.invoice_settings DEFAULT VALUES;

CREATE SEQUENCE public.invoice_number_seq;

CREATE TABLE public.invoices (
  id uuid PRIMARY KEY,
  invoice_number text NOT NULL UNIQUE DEFAULT (
    to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYMMDDHH24MISS') ||
    regexp_replace(nextval('public.invoice_number_seq')::text, '^([0-9])$', '0\1')
  ),
  project_name text NOT NULL CHECK (length(btrim(project_name)) BETWEEN 1 AND 200),
  status text NOT NULL CHECK (status IN ('draft', 'sent', 'paid', 'cancelled')),
  invoice_date date NOT NULL,
  company jsonb NOT NULL,
  bill_to jsonb NOT NULL CHECK (length(btrim(coalesce(bill_to->>'name', ''))) > 0),
  logo_id uuid REFERENCES public.invoice_logos(id),
  use_default_logo boolean NOT NULL,
  notes text NOT NULL DEFAULT '',
  manual_total numeric(14,2) CHECK (manual_total > 0),
  invoice_total numeric(14,2) NOT NULL CHECK (invoice_total >= 0),
  original_amount_due numeric(14,2) CHECK (original_amount_due >= 0),
  request_type text NOT NULL CHECK (request_type IN ('full', 'percentage')),
  request_percentage numeric(5,2),
  amount_already_paid numeric(14,2) NOT NULL CHECK (amount_already_paid >= 0),
  revision integer NOT NULL DEFAULT 1,
  created_by uuid REFERENCES public.crm_users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.crm_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK (
    (request_type = 'full' AND request_percentage IS NULL) OR
    (request_type = 'percentage' AND request_percentage IS NOT NULL AND request_percentage > 0 AND request_percentage <= 100)
  )
);

CREATE INDEX invoices_active_list_idx ON public.invoices (invoice_date DESC, created_at DESC, id DESC)
  WHERE deleted_at IS NULL;

CREATE TABLE public.invoice_line_items (
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  description text NOT NULL CHECK (length(btrim(description)) > 0),
  amount numeric(14,2) CHECK (amount >= 0),
  PRIMARY KEY (invoice_id, sort_order)
);

CREATE TABLE public.invoice_payments (
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  sort_order integer NOT NULL CHECK (sort_order >= 0),
  payment_date date,
  amount numeric(14,2) NOT NULL CHECK (amount >= 0),
  note text NOT NULL DEFAULT '',
  PRIMARY KEY (invoice_id, sort_order)
);
