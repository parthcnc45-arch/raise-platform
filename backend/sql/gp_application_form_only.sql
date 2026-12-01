-- Form tables for an existing public.gp_applications table with a UUID primary key (id).
BEGIN;

-- One row per application. Form answers are stored in named columns, including incomplete drafts.
CREATE TABLE IF NOT EXISTS public.gp_application_answers (
  application_id uuid PRIMARY KEY
    REFERENCES public.gp_applications(id) ON DELETE CASCADE,

  -- Company information.
  firm_name text,
  applicant_first_name text,
  applicant_last_name text,
  contact_email text,
  presenter_option text,
  referred_by text,
  job_title text,
  linkedin_url text,
  website text,
  headquarters text,
  investor_background text,

  -- Team and ownership demographics.
  partner_men text,
  partner_women text,
  partner_other_gender text,
  partner_ethnicities text,
  ownership_men text,
  ownership_women text,
  ownership_other_gender text,
  ownership_white text,
  ownership_bipoc text,
  ownership_other_race text,
  team_also_includes text,

  -- Company focus and strategy.
  investment_stages text,
  investment_thesis text,
  thematic_focus text,
  ai_year text,
  ai_percent text,
  has_geo_focus text,
  geo_focus text,
  total_committed_capital text,
  first_investment_year text,
  blind_pool_funds text,
  spvs text,
  fundraising_timing text,
  target_fund_size text,
  min_check_size text,
  expected_final_close text,
  service_legal text,
  service_fund_admin text,
  service_tax text,
  service_audit text,
  service_compliance text,
  service_insurance text,
  has_cfo text,

  -- Track record and profile publication choices.
  deck_file_name text,
  performance_option text,
  number_of_funds text,
  supplemental_info text,
  publish_option text,
  company_logo_name text,
  headshot_name text,
  headline text,
  executive_summary text,
  share_deck text,
  allow_performance text,
  show_email text,

  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gp_application_answers
  ADD COLUMN IF NOT EXISTS last_completed_step smallint NOT NULL DEFAULT 0
  CHECK (last_completed_step BETWEEN 0 AND 5);

-- A separate row per fund allows the form's repeated fund fields to remain relational.
CREATE TABLE IF NOT EXISTS public.gp_application_funds (
  application_id uuid NOT NULL
    REFERENCES public.gp_applications(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 10),
  fund_name text,
  fund_type text,
  vintage text,
  as_of text,
  fund_size text,
  called text,
  dpi text,
  rvpi text,
  net_irr text,
  PRIMARY KEY (application_id, position)
);

-- The portal captures up to three portfolio companies per application.
CREATE TABLE IF NOT EXISTS public.gp_application_portfolio_companies (
  application_id uuid NOT NULL
    REFERENCES public.gp_applications(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 3),
  company_name text,
  website text,
  stage text,
  status text,
  first_investment_year text,
  first_investment_amount text,
  initial_ownership text,
  total_invested text,
  current_ownership text,
  board_seat text,
  comment text,
  PRIMARY KEY (application_id, position)
);

-- Store deck metadata and the path to the PDF in Supabase Storage.
-- The file bytes belong in Storage; this table stores one row per deck version.
CREATE TABLE IF NOT EXISTS public.gp_application_deck_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL
    REFERENCES public.gp_applications(id) ON DELETE CASCADE,
  original_file_name text NOT NULL,
  storage_bucket text NOT NULL DEFAULT 'gp-application-decks',
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL DEFAULT 'application/pdf'
    CHECK (mime_type = 'application/pdf'),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0),
  checksum_sha256 text,
  is_current boolean NOT NULL DEFAULT true,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  replaced_at timestamptz,
  removed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS gp_application_deck_files_one_current_idx
  ON public.gp_application_deck_files (application_id)
  WHERE is_current = true AND removed_at IS NULL;

CREATE INDEX IF NOT EXISTS gp_application_deck_files_application_history_idx
  ON public.gp_application_deck_files (application_id, uploaded_at DESC);

-- Store profile image metadata and Supabase Storage paths, not temporary browser preview URLs.
CREATE TABLE IF NOT EXISTS public.gp_application_profile_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL
    REFERENCES public.gp_applications(id) ON DELETE CASCADE,
  image_type text NOT NULL CHECK (image_type IN ('company_logo', 'headshot')),
  original_file_name text NOT NULL,
  storage_bucket text NOT NULL DEFAULT 'gp-application-profile-images',
  storage_path text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type LIKE 'image/%'),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0),
  checksum_sha256 text,
  is_current boolean NOT NULL DEFAULT true,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  replaced_at timestamptz,
  removed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS gp_application_profile_images_one_current_idx
  ON public.gp_application_profile_images (application_id, image_type)
  WHERE is_current = true AND removed_at IS NULL;

CREATE INDEX IF NOT EXISTS gp_application_profile_images_history_idx
  ON public.gp_application_profile_images (application_id, image_type, uploaded_at DESC);

ALTER TABLE public.gp_application_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gp_application_funds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gp_application_portfolio_companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gp_application_deck_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gp_application_profile_images ENABLE ROW LEVEL SECURITY;

COMMIT;
