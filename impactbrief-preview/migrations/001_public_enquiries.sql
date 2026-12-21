-- ImpactBrief public walkthrough requests and platform-level inbox access.
-- Additive migration: does not modify or delete existing programme records.
CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES public.app_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.public_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 120),
  work_email text NOT NULL CHECK (char_length(work_email) BETWEEN 3 AND 254),
  organization text NOT NULL CHECK (char_length(organization) BETWEEN 1 AND 160),
  job_title text NOT NULL DEFAULT '' CHECK (char_length(job_title) <= 100),
  organization_type text NOT NULL CHECK (organization_type IN ('ngo','foundation','csr','government','social_enterprise','other')),
  programme_scale text NOT NULL CHECK (programme_scale IN ('1-5','6-20','21-50','51+','not_sure')),
  reporting_frequency text NOT NULL CHECK (reporting_frequency IN ('monthly','quarterly','mixed','manual','other')),
  primary_need text NOT NULL CHECK (primary_need IN ('reporting','evidence_quality','team_coordination','outcomes','governance','other')),
  timeline text NOT NULL CHECK (timeline IN ('exploring','within_3_months','within_6_months','later')),
  consented_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','reviewing','qualified','contacted','not_fit','closed')),
  internal_notes text NOT NULL DEFAULT '' CHECK (char_length(internal_notes) <= 2000),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_public_enquiries_status_submitted
  ON public.public_enquiries(status, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_public_enquiries_email_submitted
  ON public.public_enquiries(lower(work_email), submitted_at DESC);
