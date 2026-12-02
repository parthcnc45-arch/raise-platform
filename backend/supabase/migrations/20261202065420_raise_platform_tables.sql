-- Baseline for an empty Supabase project. Source: raise-platform, public schema.

BEGIN;

SET LOCAL search_path = public, extensions, pg_catalog;

CREATE SEQUENCE public.gp_submission_reference_seq AS bigint START WITH 1 INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 NO CYCLE;

CREATE TABLE public.roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(50) NOT NULL,
    code character varying(50) NOT NULL,
    is_system boolean DEFAULT false,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

ALTER TABLE public.roles ADD CONSTRAINT roles_code_key UNIQUE (code);
ALTER TABLE public.roles ADD CONSTRAINT roles_pkey PRIMARY KEY (id);
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.roles FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.roles TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.roles TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.roles TO service_role;

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(100) NOT NULL,
    email character varying(255) NOT NULL,
    password text NOT NULL,
    role_id uuid,
    phone character varying(50) DEFAULT ''::character varying,
    avatar text DEFAULT ''::text,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

ALTER TABLE public.users ADD CONSTRAINT users_email_key UNIQUE (email);
ALTER TABLE public.users ADD CONSTRAINT users_pkey PRIMARY KEY (id);
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.users FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.users TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.users TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.users TO service_role;

CREATE TABLE public.events (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name character varying(25) NOT NULL,
    event_year integer NOT NULL,
    application_end_date timestamp with time zone,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    is_selected boolean DEFAULT false NOT NULL
);

ALTER TABLE public.events ADD CONSTRAINT events_pkey PRIMARY KEY (id);
CREATE UNIQUE INDEX events_one_selected_for_gp_intake ON public.events USING btree (is_selected) WHERE is_selected;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.events FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.events TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.events TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.events TO service_role;

CREATE TABLE public.gp_applications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    first_name character varying(100) NOT NULL,
    last_name character varying(100) NOT NULL,
    email character varying(255) NOT NULL,
    company character varying(255) NOT NULL,
    event_id uuid,
    status character varying(50) DEFAULT 'pending'::character varying,
    access_logs jsonb DEFAULT '[]'::jsonb,
    deleted_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    magic_link_accessed boolean DEFAULT false NOT NULL,
    magic_link_first_accessed_at timestamp with time zone,
    magic_link_last_accessed_at timestamp with time zone,
    magic_link_access_count integer DEFAULT 0 NOT NULL,
    magic_token_hash text,
    magic_link_failed_attempts integer DEFAULT 0 NOT NULL,
    magic_link_locked_until timestamp with time zone,
    magic_token_consumed_at timestamp with time zone,
    magic_session_key text,
    submitted_at timestamp with time zone,
    submission_reference text,
    lp_opted_in boolean,
    qualification_status text DEFAULT 'not_decided'::text NOT NULL,
    lp_publication_status text DEFAULT 'not_published'::text NOT NULL
);

ALTER TABLE public.gp_applications ADD CONSTRAINT gp_applications_lp_publication_status_check CHECK ((lp_publication_status = ANY (ARRAY['not_published'::text, 'published'::text])));
ALTER TABLE public.gp_applications ADD CONSTRAINT gp_applications_pkey PRIMARY KEY (id);
ALTER TABLE public.gp_applications ADD CONSTRAINT gp_applications_qualification_status_check CHECK ((qualification_status = ANY (ARRAY['not_decided'::text, 'qualified'::text, 'not_qualified'::text])));
CREATE UNIQUE INDEX gp_applications_magic_token_hash_key ON public.gp_applications USING btree (magic_token_hash) WHERE (magic_token_hash IS NOT NULL);
CREATE UNIQUE INDEX gp_applications_submission_reference_key ON public.gp_applications USING btree (submission_reference) WHERE (submission_reference IS NOT NULL);
ALTER TABLE public.gp_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gp_applications FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_applications TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_applications TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_applications TO service_role;

CREATE TABLE public.gp_firm_members (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    application_id uuid NOT NULL,
    email text NOT NULL,
    magic_token_hash text,
    magic_link_accessed boolean DEFAULT false NOT NULL,
    magic_link_first_accessed_at timestamp with time zone,
    magic_link_last_accessed_at timestamp with time zone,
    magic_link_access_count integer DEFAULT 0 NOT NULL,
    magic_link_failed_attempts integer DEFAULT 0 NOT NULL,
    magic_link_locked_until timestamp with time zone,
    added_at timestamp with time zone DEFAULT now() NOT NULL,
    removed_at timestamp with time zone,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    magic_token_consumed_at timestamp with time zone,
    magic_session_key text
);

ALTER TABLE public.gp_firm_members ADD CONSTRAINT gp_firm_members_email_check CHECK ((email = lower(email)));
ALTER TABLE public.gp_firm_members ADD CONSTRAINT gp_firm_members_pkey PRIMARY KEY (id);
CREATE UNIQUE INDEX gp_firm_members_active_email_key ON public.gp_firm_members USING btree (application_id, email) WHERE (removed_at IS NULL);
CREATE INDEX gp_firm_members_application_id_idx ON public.gp_firm_members USING btree (application_id);
CREATE INDEX gp_firm_members_email_idx ON public.gp_firm_members USING btree (email) WHERE (removed_at IS NULL);
CREATE UNIQUE INDEX gp_firm_members_magic_token_hash_key ON public.gp_firm_members USING btree (magic_token_hash) WHERE (magic_token_hash IS NOT NULL);
ALTER TABLE public.gp_firm_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gp_firm_members FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_firm_members TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_firm_members TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_firm_members TO service_role;

CREATE TABLE public.gp_application_activity_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    application_id uuid NOT NULL,
    change_group_id uuid NOT NULL,
    actor_role text NOT NULL,
    actor_member_id uuid,
    actor_user_id uuid,
    actor_email text NOT NULL,
    action text NOT NULL,
    section text,
    field_key text,
    old_value jsonb,
    new_value jsonb,
    metadata jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE public.gp_application_activity_logs ADD CONSTRAINT gp_application_activity_logs_actor_role_check CHECK ((actor_role = ANY (ARRAY['owner'::text, 'member'::text, 'admin'::text, 'system'::text])));
ALTER TABLE public.gp_application_activity_logs ADD CONSTRAINT gp_application_activity_logs_pkey PRIMARY KEY (id);
CREATE INDEX gp_application_activity_logs_field_idx ON public.gp_application_activity_logs USING btree (application_id, section, field_key);
CREATE INDEX gp_application_activity_logs_member_idx ON public.gp_application_activity_logs USING btree (actor_member_id) WHERE (actor_member_id IS NOT NULL);
CREATE INDEX gp_application_activity_logs_timeline_idx ON public.gp_application_activity_logs USING btree (application_id, created_at DESC);
ALTER TABLE public.gp_application_activity_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gp_application_activity_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_activity_logs TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_activity_logs TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_activity_logs TO service_role;

CREATE TABLE public.gp_sessions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    application_id uuid NOT NULL,
    member_id uuid,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    revoked_at timestamp with time zone
);

ALTER TABLE public.gp_sessions ADD CONSTRAINT gp_sessions_pkey PRIMARY KEY (id);
CREATE INDEX gp_sessions_application_id_idx ON public.gp_sessions USING btree (application_id);
CREATE INDEX gp_sessions_expires_at_idx ON public.gp_sessions USING btree (expires_at);
ALTER TABLE public.gp_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gp_sessions FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_sessions TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_sessions TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_sessions TO service_role;

CREATE TABLE public.gp_application_answers (
    application_id uuid NOT NULL,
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
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    last_completed_step smallint DEFAULT 0 NOT NULL
);

ALTER TABLE public.gp_application_answers ADD CONSTRAINT gp_application_answers_last_completed_step_check CHECK (((last_completed_step >= 0) AND (last_completed_step <= 5)));
ALTER TABLE public.gp_application_answers ADD CONSTRAINT gp_application_answers_pkey PRIMARY KEY (application_id);
ALTER TABLE public.gp_application_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gp_application_answers FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_answers TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_answers TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_answers TO service_role;

CREATE TABLE public.gp_application_funds (
    application_id uuid NOT NULL,
    "position" smallint NOT NULL,
    fund_name text,
    fund_type text,
    vintage text,
    as_of text,
    fund_size text,
    called text,
    dpi text,
    rvpi text,
    net_irr text
);

ALTER TABLE public.gp_application_funds ADD CONSTRAINT gp_application_funds_pkey PRIMARY KEY (application_id, "position");
ALTER TABLE public.gp_application_funds ADD CONSTRAINT gp_application_funds_position_check CHECK ((("position" >= 1) AND ("position" <= 10)));
ALTER TABLE public.gp_application_funds ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gp_application_funds FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_funds TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_funds TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_funds TO service_role;

CREATE TABLE public.gp_application_portfolio_companies (
    application_id uuid NOT NULL,
    "position" smallint NOT NULL,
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
    comment text
);

ALTER TABLE public.gp_application_portfolio_companies ADD CONSTRAINT gp_application_portfolio_companies_pkey PRIMARY KEY (application_id, "position");
ALTER TABLE public.gp_application_portfolio_companies ADD CONSTRAINT gp_application_portfolio_companies_position_check CHECK ((("position" >= 1) AND ("position" <= 3)));
ALTER TABLE public.gp_application_portfolio_companies ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gp_application_portfolio_companies FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_portfolio_companies TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_portfolio_companies TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_portfolio_companies TO service_role;

CREATE TABLE public.gp_application_deck_files (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    application_id uuid NOT NULL,
    original_file_name text NOT NULL,
    storage_bucket text DEFAULT 'gp-application-decks'::text NOT NULL,
    storage_path text NOT NULL,
    mime_type text DEFAULT 'application/pdf'::text NOT NULL,
    file_size_bytes bigint NOT NULL,
    checksum_sha256 text,
    is_current boolean DEFAULT true NOT NULL,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    replaced_at timestamp with time zone,
    removed_at timestamp with time zone
);

ALTER TABLE public.gp_application_deck_files ADD CONSTRAINT gp_application_deck_files_file_size_bytes_check CHECK ((file_size_bytes > 0));
ALTER TABLE public.gp_application_deck_files ADD CONSTRAINT gp_application_deck_files_mime_type_check CHECK ((mime_type = 'application/pdf'::text));
ALTER TABLE public.gp_application_deck_files ADD CONSTRAINT gp_application_deck_files_pkey PRIMARY KEY (id);
ALTER TABLE public.gp_application_deck_files ADD CONSTRAINT gp_application_deck_files_storage_path_key UNIQUE (storage_path);
CREATE INDEX gp_application_deck_files_application_history_idx ON public.gp_application_deck_files USING btree (application_id, uploaded_at DESC);
CREATE UNIQUE INDEX gp_application_deck_files_one_current_idx ON public.gp_application_deck_files USING btree (application_id) WHERE ((is_current = true) AND (removed_at IS NULL));
ALTER TABLE public.gp_application_deck_files ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gp_application_deck_files FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_deck_files TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_deck_files TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_deck_files TO service_role;

CREATE TABLE public.gp_application_profile_images (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    application_id uuid NOT NULL,
    image_type text NOT NULL,
    original_file_name text NOT NULL,
    storage_bucket text DEFAULT 'gp-application-profile-images'::text NOT NULL,
    storage_path text NOT NULL,
    mime_type text NOT NULL,
    file_size_bytes bigint NOT NULL,
    checksum_sha256 text,
    is_current boolean DEFAULT true NOT NULL,
    uploaded_at timestamp with time zone DEFAULT now() NOT NULL,
    replaced_at timestamp with time zone,
    removed_at timestamp with time zone
);

ALTER TABLE public.gp_application_profile_images ADD CONSTRAINT gp_application_profile_images_file_size_bytes_check CHECK ((file_size_bytes > 0));
ALTER TABLE public.gp_application_profile_images ADD CONSTRAINT gp_application_profile_images_image_type_check CHECK ((image_type = ANY (ARRAY['company_logo'::text, 'headshot'::text])));
ALTER TABLE public.gp_application_profile_images ADD CONSTRAINT gp_application_profile_images_mime_type_check CHECK ((mime_type ~~ 'image/%'::text));
ALTER TABLE public.gp_application_profile_images ADD CONSTRAINT gp_application_profile_images_pkey PRIMARY KEY (id);
ALTER TABLE public.gp_application_profile_images ADD CONSTRAINT gp_application_profile_images_storage_path_key UNIQUE (storage_path);
CREATE INDEX gp_application_profile_images_history_idx ON public.gp_application_profile_images USING btree (application_id, image_type, uploaded_at DESC);
CREATE UNIQUE INDEX gp_application_profile_images_one_current_idx ON public.gp_application_profile_images USING btree (application_id, image_type) WHERE ((is_current = true) AND (removed_at IS NULL));
ALTER TABLE public.gp_application_profile_images ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.gp_application_profile_images FROM PUBLIC, anon, authenticated, service_role;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_profile_images TO anon;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_profile_images TO authenticated;
GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE public.gp_application_profile_images TO service_role;

-- Add references after all primary and unique constraints exist.

ALTER TABLE public.users ADD CONSTRAINT users_role_id_fkey FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT;

ALTER TABLE public.gp_applications ADD CONSTRAINT gp_applications_event_id_fkey FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE;

ALTER TABLE public.gp_firm_members ADD CONSTRAINT gp_firm_members_application_id_fkey FOREIGN KEY (application_id) REFERENCES gp_applications(id) ON DELETE CASCADE;

ALTER TABLE public.gp_application_activity_logs ADD CONSTRAINT gp_application_activity_logs_actor_member_id_fkey FOREIGN KEY (actor_member_id) REFERENCES gp_firm_members(id) ON DELETE SET NULL;

ALTER TABLE public.gp_application_activity_logs ADD CONSTRAINT gp_application_activity_logs_actor_user_id_fkey FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE public.gp_application_activity_logs ADD CONSTRAINT gp_application_activity_logs_application_id_fkey FOREIGN KEY (application_id) REFERENCES gp_applications(id) ON DELETE CASCADE;

ALTER TABLE public.gp_sessions ADD CONSTRAINT gp_sessions_application_id_fkey FOREIGN KEY (application_id) REFERENCES gp_applications(id) ON DELETE CASCADE;

ALTER TABLE public.gp_sessions ADD CONSTRAINT gp_sessions_member_id_fkey FOREIGN KEY (member_id) REFERENCES gp_firm_members(id) ON DELETE CASCADE;

ALTER TABLE public.gp_application_answers ADD CONSTRAINT gp_application_answers_application_id_fkey FOREIGN KEY (application_id) REFERENCES gp_applications(id) ON DELETE CASCADE;

ALTER TABLE public.gp_application_funds ADD CONSTRAINT gp_application_funds_application_id_fkey FOREIGN KEY (application_id) REFERENCES gp_applications(id) ON DELETE CASCADE;

ALTER TABLE public.gp_application_portfolio_companies ADD CONSTRAINT gp_application_portfolio_companies_application_id_fkey FOREIGN KEY (application_id) REFERENCES gp_applications(id) ON DELETE CASCADE;

ALTER TABLE public.gp_application_deck_files ADD CONSTRAINT gp_application_deck_files_application_id_fkey FOREIGN KEY (application_id) REFERENCES gp_applications(id) ON DELETE CASCADE;

ALTER TABLE public.gp_application_profile_images ADD CONSTRAINT gp_application_profile_images_application_id_fkey FOREIGN KEY (application_id) REFERENCES gp_applications(id) ON DELETE CASCADE;

REVOKE ALL PRIVILEGES ON SEQUENCE public.gp_submission_reference_seq FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, UPDATE, USAGE ON SEQUENCE public.gp_submission_reference_seq TO anon;
GRANT SELECT, UPDATE, USAGE ON SEQUENCE public.gp_submission_reference_seq TO authenticated;
GRANT SELECT, UPDATE, USAGE ON SEQUENCE public.gp_submission_reference_seq TO service_role;

COMMIT;
