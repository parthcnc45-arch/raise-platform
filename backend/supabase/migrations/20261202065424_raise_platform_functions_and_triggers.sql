-- Application functions, their execution privileges, and table triggers.

BEGIN;

SET LOCAL search_path = public, extensions, pg_catalog;

CREATE OR REPLACE FUNCTION public.track_gp_application_magic_link_access(application_id uuid)
 RETURNS SETOF gp_applications
 LANGUAGE sql
AS $function$
  UPDATE public.gp_applications
  SET magic_link_accessed = true,
      magic_link_first_accessed_at = COALESCE(magic_link_first_accessed_at, now()),
      magic_link_last_accessed_at = now(),
      magic_link_access_count = COALESCE(magic_link_access_count, 0) + 1,
      magic_link_failed_attempts = 0,
      magic_link_locked_until = NULL
  WHERE id = application_id
  RETURNING *;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.track_gp_application_magic_link_access(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.track_gp_application_magic_link_access(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.record_gp_application_magic_link_failure(application_id uuid, max_attempts integer DEFAULT 5, lock_minutes integer DEFAULT 15)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_locked_until timestamptz;
BEGIN
  UPDATE public.gp_applications
  SET magic_link_failed_attempts = CASE
        WHEN magic_link_locked_until IS NOT NULL AND magic_link_locked_until <= now() THEN 1
        ELSE COALESCE(magic_link_failed_attempts, 0) + 1
      END,
      magic_link_locked_until = CASE
        WHEN (CASE
                WHEN magic_link_locked_until IS NOT NULL AND magic_link_locked_until <= now() THEN 1
                ELSE COALESCE(magic_link_failed_attempts, 0) + 1
              END) >= max_attempts
        THEN now() + make_interval(mins => lock_minutes)
        ELSE magic_link_locked_until
      END
  WHERE id = application_id
  RETURNING magic_link_locked_until INTO v_locked_until;

  RETURN v_locked_until;
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.record_gp_application_magic_link_failure(uuid,integer,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_gp_application_magic_link_failure(uuid,integer,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.select_gp_intake_event(event_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  LOCK TABLE public.events IN SHARE ROW EXCLUSIVE MODE;

  IF NOT EXISTS (SELECT 1 FROM public.events WHERE id = event_id AND is_active) THEN
    RAISE EXCEPTION 'Select an active event cycle.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.events SET is_selected = false WHERE is_selected AND id <> event_id;
  UPDATE public.events SET is_selected = true WHERE id = event_id AND NOT is_selected;
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.select_gp_intake_event(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.select_gp_intake_event(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.select_new_gp_intake_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
  -- Serialize concurrent inserts before moving the single selection flag.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('public.events.gp_intake_selection', 0)
  );

  UPDATE public.events
  SET is_selected = false
  WHERE is_selected AND id <> NEW.id;

  UPDATE public.events
  SET is_selected = true
  WHERE id = NEW.id AND NOT is_selected;

  RETURN NEW;
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.select_new_gp_intake_event() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.select_new_gp_intake_event() TO service_role;

CREATE OR REPLACE FUNCTION public.set_gp_firm_members_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.set_gp_firm_members_updated_at() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_gp_firm_members_updated_at() TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_gp_firm_members_updated_at() TO anon;
GRANT EXECUTE ON FUNCTION public.set_gp_firm_members_updated_at() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_gp_firm_members_updated_at() TO service_role;

CREATE OR REPLACE FUNCTION public.track_gp_firm_member_magic_link_access(member_id uuid)
 RETURNS SETOF gp_firm_members
 LANGUAGE sql
AS $function$
  UPDATE public.gp_firm_members
  SET magic_link_accessed = true,
      magic_link_first_accessed_at = COALESCE(magic_link_first_accessed_at, now()),
      magic_link_last_accessed_at = now(),
      magic_link_access_count = COALESCE(magic_link_access_count, 0) + 1,
      magic_link_failed_attempts = 0,
      magic_link_locked_until = NULL
  WHERE id = member_id
    AND removed_at IS NULL
  RETURNING *;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.track_gp_firm_member_magic_link_access(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.track_gp_firm_member_magic_link_access(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.prevent_gp_application_activity_log_changes()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  -- Allow changes made by foreign-key actions (ON DELETE CASCADE / SET NULL); block direct changes.
  IF pg_trigger_depth() > 1 THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'gp_application_activity_logs is append-only';
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.prevent_gp_application_activity_log_changes() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.prevent_gp_application_activity_log_changes() TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.prevent_gp_application_activity_log_changes() TO anon;
GRANT EXECUTE ON FUNCTION public.prevent_gp_application_activity_log_changes() TO authenticated;
GRANT EXECUTE ON FUNCTION public.prevent_gp_application_activity_log_changes() TO service_role;

CREATE OR REPLACE FUNCTION public.consume_gp_application_magic_link(p_application_id uuid, p_token_hash text)
 RETURNS SETOF gp_applications
 LANGUAGE sql
AS $function$
  UPDATE public.gp_applications
  SET magic_token_consumed_at = now(),
      magic_session_key = COALESCE(magic_session_key, left(p_token_hash, 16)),
      magic_link_accessed = true,
      magic_link_first_accessed_at = COALESCE(magic_link_first_accessed_at, now()),
      magic_link_last_accessed_at = now(),
      magic_link_access_count = COALESCE(magic_link_access_count, 0) + 1,
      magic_link_failed_attempts = 0,
      magic_link_locked_until = NULL
  WHERE id = p_application_id
    AND magic_token_hash = p_token_hash
    AND magic_token_consumed_at IS NULL
    AND deleted_at IS NULL
  RETURNING *;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.consume_gp_application_magic_link(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.consume_gp_application_magic_link(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_gp_firm_member_magic_link(p_member_id uuid, p_token_hash text)
 RETURNS SETOF gp_firm_members
 LANGUAGE sql
AS $function$
  UPDATE public.gp_firm_members
  SET magic_token_consumed_at = now(),
      magic_session_key = COALESCE(magic_session_key, left(p_token_hash, 16)),
      magic_link_accessed = true,
      magic_link_first_accessed_at = COALESCE(magic_link_first_accessed_at, now()),
      magic_link_last_accessed_at = now(),
      magic_link_access_count = COALESCE(magic_link_access_count, 0) + 1,
      magic_link_failed_attempts = 0,
      magic_link_locked_until = NULL
  WHERE id = p_member_id
    AND magic_token_hash = p_token_hash
    AND magic_token_consumed_at IS NULL
    AND removed_at IS NULL
  RETURNING *;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.consume_gp_firm_member_magic_link(uuid,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.consume_gp_firm_member_magic_link(uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.redeem_gp_application_magic_link(p_application_id uuid, p_token_hash text, p_session_ttl_seconds double precision)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_app public.gp_applications;
  v_session_id uuid;
BEGIN
  IF p_session_ttl_seconds IS NULL OR p_session_ttl_seconds <= 0 THEN
    RAISE EXCEPTION 'p_session_ttl_seconds must be positive';
  END IF;

  UPDATE public.gp_applications
  SET magic_token_consumed_at = now(),
      magic_session_key = COALESCE(magic_session_key, left(p_token_hash, 16)),
      magic_link_accessed = true,
      magic_link_first_accessed_at = COALESCE(magic_link_first_accessed_at, now()),
      magic_link_last_accessed_at = now(),
      magic_link_access_count = COALESCE(magic_link_access_count, 0) + 1,
      magic_link_failed_attempts = 0,
      magic_link_locked_until = NULL
  WHERE id = p_application_id
    AND magic_token_hash = p_token_hash
    AND magic_token_consumed_at IS NULL
    AND deleted_at IS NULL
  RETURNING * INTO v_app;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  -- If this INSERT fails, the exception aborts the function and the UPDATE above is rolled back.
  INSERT INTO public.gp_sessions (application_id, member_id, expires_at)
  VALUES (v_app.id, NULL, now() + make_interval(secs => p_session_ttl_seconds))
  RETURNING id INTO v_session_id;

  RETURN jsonb_build_object('application', to_jsonb(v_app), 'session_id', v_session_id);
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.redeem_gp_application_magic_link(uuid,text,double precision) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.redeem_gp_application_magic_link(uuid,text,double precision) TO service_role;

CREATE OR REPLACE FUNCTION public.redeem_gp_firm_member_magic_link(p_member_id uuid, p_token_hash text, p_session_ttl_seconds double precision)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_member public.gp_firm_members;
  v_session_id uuid;
BEGIN
  IF p_session_ttl_seconds IS NULL OR p_session_ttl_seconds <= 0 THEN
    RAISE EXCEPTION 'p_session_ttl_seconds must be positive';
  END IF;

  UPDATE public.gp_firm_members
  SET magic_token_consumed_at = now(),
      magic_session_key = COALESCE(magic_session_key, left(p_token_hash, 16)),
      magic_link_accessed = true,
      magic_link_first_accessed_at = COALESCE(magic_link_first_accessed_at, now()),
      magic_link_last_accessed_at = now(),
      magic_link_access_count = COALESCE(magic_link_access_count, 0) + 1,
      magic_link_failed_attempts = 0,
      magic_link_locked_until = NULL
  WHERE id = p_member_id
    AND magic_token_hash = p_token_hash
    AND magic_token_consumed_at IS NULL
    AND removed_at IS NULL
  RETURNING * INTO v_member;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.gp_sessions (application_id, member_id, expires_at)
  VALUES (v_member.application_id, v_member.id, now() + make_interval(secs => p_session_ttl_seconds))
  RETURNING id INTO v_session_id;

  RETURN jsonb_build_object('member', to_jsonb(v_member), 'session_id', v_session_id);
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.redeem_gp_firm_member_magic_link(uuid,text,double precision) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.redeem_gp_firm_member_magic_link(uuid,text,double precision) TO service_role;

CREATE OR REPLACE FUNCTION public.submit_gp_application(p_application_id uuid, p_form_data jsonb, p_opted_in boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_app public.gp_applications;
BEGIN
  UPDATE public.gp_applications
  SET form_data = p_form_data,
      lp_opted_in = p_opted_in,
      submitted_at = now(),
      submission_reference = 'RAISE-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.gp_submission_reference_seq')::text, 4, '0')
  WHERE id = p_application_id
    AND submitted_at IS NULL
    AND deleted_at IS NULL
  RETURNING * INTO v_app;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'already', false,
      'reference', v_app.submission_reference,
      'submitted_at', v_app.submitted_at,
      'lp_opted_in', v_app.lp_opted_in,
      'qualification_status', v_app.qualification_status,
      'lp_publication_status', v_app.lp_publication_status
    );
  END IF;

  SELECT * INTO v_app FROM public.gp_applications WHERE id = p_application_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'already', true,
    'reference', v_app.submission_reference,
    'submitted_at', v_app.submitted_at,
    'lp_opted_in', v_app.lp_opted_in,
    'qualification_status', v_app.qualification_status,
    'lp_publication_status', v_app.lp_publication_status
  );
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.submit_gp_application(uuid,jsonb,boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_gp_application(uuid,jsonb,boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.gp_form_lock(p_id uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  submitted timestamptz;
BEGIN
  SELECT submitted_at INTO submitted FROM public.gp_applications
    WHERE id = p_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'PT404', MESSAGE = 'Application not found.'; END IF;
  RETURN submitted;
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.gp_form_lock(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gp_form_lock(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.gp_form_validate(p_id uuid, p_step integer)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  a public.gp_application_answers%ROWTYPE;
  shares text[];
  themes text[];
  row_count integer;
BEGIN
  SELECT * INTO STRICT a FROM public.gp_application_answers WHERE application_id = p_id;
  CASE p_step
  WHEN 1 THEN
    IF num_nulls(a.firm_name, a.applicant_first_name, a.applicant_last_name, a.contact_email,
      a.presenter_option, a.job_title, a.headquarters, a.investor_background,
      a.partner_men, a.partner_women, a.partner_other_gender) > 0
      OR a.contact_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
      OR a.presenter_option NOT IN ('Yes', 'No') THEN
      RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Complete the contact, company and team fields in step 1.';
    END IF;
    FOREACH shares SLICE 1 IN ARRAY ARRAY[
      ARRAY[a.ownership_men,a.ownership_women,a.ownership_other_gender],
      ARRAY[a.ownership_white,a.ownership_bipoc,a.ownership_other_race]] LOOP
      IF EXISTS (SELECT FROM unnest(shares) v WHERE v IS NOT NULL) THEN
        IF EXISTS (SELECT FROM unnest(shares) v WHERE length(v) > 32 OR v !~ '^[0-9]+(\.[0-9]+)?%?$') THEN
          RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Ownership percentages must be numbers from 0 to 100.';
        END IF;
        IF (SELECT sum(rtrim(v, '%')::numeric) FROM unnest(shares) v) <> 100 THEN
          RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Each ownership group entered must total 100%.';
        END IF;
      END IF;
    END LOOP;
  WHEN 2 THEN
    IF num_nulls(a.investment_thesis, a.has_geo_focus, a.first_investment_year, a.blind_pool_funds,
      a.spvs, a.fundraising_timing, a.service_legal, a.service_fund_admin, a.service_tax,
      a.service_audit, a.service_compliance, a.service_insurance) > 0
      OR a.investment_thesis NOT IN ('Generalist', 'Investment Theme') OR a.has_geo_focus NOT IN ('Yes', 'No') THEN
      RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Complete the investment strategy and service provider fields in step 2.';
    END IF;
    IF a.investment_thesis = 'Investment Theme' THEN
      themes := ARRAY(SELECT btrim(v) FROM unnest(string_to_array(a.thematic_focus, ',')) v WHERE btrim(v) <> '');
      IF cardinality(themes) NOT BETWEEN 1 AND 4 OR ('AI' = ANY(themes) AND num_nulls(a.ai_year,a.ai_percent) > 0) THEN
        RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Select one to four themes and complete the AI fields if applicable.';
      END IF;
    END IF;
    IF a.fundraising_timing = 'In Market Now' AND num_nulls(a.min_check_size, a.expected_final_close) > 0 THEN
      RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Enter minimum check size and expected final close.';
    END IF;
  WHEN 3 THEN
    IF NOT EXISTS (SELECT FROM public.gp_application_deck_files WHERE application_id = p_id AND is_current AND removed_at IS NULL) THEN
      RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Upload a deck before completing step 3.';
    END IF;
    SELECT count(*) INTO row_count FROM public.gp_application_funds WHERE application_id = p_id;
    IF a.number_of_funds IS NULL OR NOT (a.number_of_funds = row_count::text AND row_count BETWEEN 1 AND 10
      OR a.number_of_funds IN ('na','undisclosed') AND row_count = 0) THEN
      RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'The selected track record count must match the supplied funds.';
    END IF;
  WHEN 4 THEN
    NULL; -- All three portfolio highlights are optional.
  WHEN 5 THEN
    IF a.publish_option IS NULL OR a.publish_option NOT IN ('Yes','No')
      OR (a.publish_option = 'Yes' AND (num_nulls(a.headline,a.share_deck,a.allow_performance) > 0
          OR a.share_deck NOT IN ('Yes','No') OR a.allow_performance NOT IN ('Yes','No'))) THEN
      RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Complete the publication choice, headline and sharing permissions in step 5.';
    END IF;
  END CASE;
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.gp_form_validate(uuid,integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gp_form_validate(uuid,integer) TO service_role;

CREATE OR REPLACE FUNCTION public.gp_form_save_step(p_id uuid, p_step integer, p_complete boolean, p_answers json, p_rows json)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  progress integer;
  incoming public.gp_application_answers%ROWTYPE;
BEGIN
  IF public.gp_form_lock(p_id) IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'This application has already been submitted.';
  END IF;
  INSERT INTO public.gp_application_answers (application_id) VALUES (p_id) ON CONFLICT DO NOTHING;
  SELECT last_completed_step INTO progress FROM public.gp_application_answers WHERE application_id = p_id;
  IF p_step NOT BETWEEN 1 AND 5 OR p_step > progress + 1 THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Complete the preceding steps first.';
  END IF;
  incoming := json_populate_record(NULL::public.gp_application_answers, p_answers);
  CASE p_step
  WHEN 1 THEN
    UPDATE public.gp_application_answers SET
      firm_name = incoming.firm_name,
      applicant_first_name = incoming.applicant_first_name,
      applicant_last_name = incoming.applicant_last_name,
      contact_email = incoming.contact_email,
      presenter_option = incoming.presenter_option,
      referred_by = incoming.referred_by,
      job_title = incoming.job_title,
      linkedin_url = incoming.linkedin_url,
      website = incoming.website,
      headquarters = incoming.headquarters,
      investor_background = incoming.investor_background,
      partner_men = incoming.partner_men,
      partner_women = incoming.partner_women,
      partner_other_gender = incoming.partner_other_gender,
      partner_ethnicities = incoming.partner_ethnicities,
      ownership_men = incoming.ownership_men,
      ownership_women = incoming.ownership_women,
      ownership_other_gender = incoming.ownership_other_gender,
      ownership_white = incoming.ownership_white,
      ownership_bipoc = incoming.ownership_bipoc,
      ownership_other_race = incoming.ownership_other_race,
      team_also_includes = incoming.team_also_includes
    WHERE application_id = p_id;
  WHEN 2 THEN
    UPDATE public.gp_application_answers SET
      investment_stages = incoming.investment_stages,
      investment_thesis = incoming.investment_thesis,
      thematic_focus = incoming.thematic_focus,
      ai_year = incoming.ai_year,
      ai_percent = incoming.ai_percent,
      has_geo_focus = incoming.has_geo_focus,
      geo_focus = incoming.geo_focus,
      total_committed_capital = incoming.total_committed_capital,
      first_investment_year = incoming.first_investment_year,
      blind_pool_funds = incoming.blind_pool_funds,
      spvs = incoming.spvs,
      fundraising_timing = incoming.fundraising_timing,
      target_fund_size = incoming.target_fund_size,
      min_check_size = incoming.min_check_size,
      expected_final_close = incoming.expected_final_close,
      service_legal = incoming.service_legal,
      service_fund_admin = incoming.service_fund_admin,
      service_tax = incoming.service_tax,
      service_audit = incoming.service_audit,
      service_compliance = incoming.service_compliance,
      service_insurance = incoming.service_insurance,
      has_cfo = incoming.has_cfo
    WHERE application_id = p_id;
  WHEN 3 THEN
    UPDATE public.gp_application_answers SET
      performance_option = incoming.performance_option,
      number_of_funds = incoming.number_of_funds,
      supplemental_info = incoming.supplemental_info
    WHERE application_id = p_id;
    DELETE FROM public.gp_application_funds WHERE application_id = p_id;
    INSERT INTO public.gp_application_funds (application_id, position, fund_name, fund_type, vintage, as_of, fund_size, called, dpi, rvpi, net_irr)
      SELECT p_id, item.pos, r.fund_name, r.fund_type, r.vintage, r.as_of, r.fund_size, r.called, r.dpi, r.rvpi, r.net_irr
      FROM json_array_elements(p_rows) WITH ORDINALITY AS item(val, pos)
      CROSS JOIN LATERAL json_populate_record(NULL::public.gp_application_funds, item.val) AS r;
  WHEN 4 THEN
    DELETE FROM public.gp_application_portfolio_companies WHERE application_id = p_id;
    INSERT INTO public.gp_application_portfolio_companies (application_id, position, company_name, website, stage, status, first_investment_year, first_investment_amount, initial_ownership, total_invested, current_ownership, board_seat, comment)
      SELECT p_id, item.pos, r.company_name, r.website, r.stage, r.status, r.first_investment_year, r.first_investment_amount, r.initial_ownership, r.total_invested, r.current_ownership, r.board_seat, r.comment
      FROM json_array_elements(p_rows) WITH ORDINALITY AS item(val, pos)
      CROSS JOIN LATERAL json_populate_record(NULL::public.gp_application_portfolio_companies, item.val) AS r;
  WHEN 5 THEN
    UPDATE public.gp_application_answers SET
      publish_option = incoming.publish_option,
      headline = incoming.headline,
      executive_summary = incoming.executive_summary,
      share_deck = incoming.share_deck,
      allow_performance = incoming.allow_performance,
      show_email = incoming.show_email
    WHERE application_id = p_id;
  END CASE;
  IF p_complete OR p_step <= progress THEN
    PERFORM public.gp_form_validate(p_id, p_step);
    progress := greatest(progress, p_step);
  END IF;
  UPDATE public.gp_application_answers SET last_completed_step = progress, updated_at = now() WHERE application_id = p_id;
  RETURN progress;
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.gp_form_save_step(uuid,integer,boolean,json,json) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gp_form_save_step(uuid,integer,boolean,json,json) TO service_role;

CREATE OR REPLACE FUNCTION public.gp_form_submit(p_id uuid)
 RETURNS TABLE(reference text, submitted_at timestamp with time zone, opted_in boolean, already_submitted boolean)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  already boolean := public.gp_form_lock(p_id) IS NOT NULL;
  step integer;
BEGIN
  IF NOT already THEN
    IF NOT EXISTS (SELECT FROM public.gp_application_answers WHERE application_id = p_id AND last_completed_step = 5) THEN
      RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Complete all five steps before submitting.';
    END IF;
    FOR step IN 1..5 LOOP PERFORM public.gp_form_validate(p_id, step); END LOOP;
    UPDATE public.gp_applications app SET
      submitted_at = now(), updated_at = now(),
      submission_reference = coalesce(app.submission_reference, 'RAISE-' || to_char(now(),'YYYY') || '-' || upper(app.id::text)),
      lp_opted_in = (a.publish_option = 'Yes')
    FROM public.gp_application_answers a WHERE app.id = p_id AND a.application_id = app.id;
  END IF;
  RETURN QUERY SELECT app.submission_reference, app.submitted_at, app.lp_opted_in, already
    FROM public.gp_applications app WHERE app.id = p_id;
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.gp_form_submit(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gp_form_submit(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.gp_form_set_file(p_id uuid, p_kind text, p_file_id uuid, p_name text, p_mime text, p_bytes bigint, p_checksum text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  path text := p_id::text || '/' || p_file_id::text;
BEGIN
  IF public.gp_form_lock(p_id) IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'This application has already been submitted.';
  END IF;
  INSERT INTO public.gp_application_answers (application_id) VALUES (p_id) ON CONFLICT DO NOTHING;
  IF p_kind = 'deck' THEN
    UPDATE public.gp_application_deck_files SET is_current = false,
      replaced_at = CASE WHEN p_file_id IS NOT NULL THEN now() END,
      removed_at = CASE WHEN p_file_id IS NULL THEN now() END
      WHERE application_id = p_id AND is_current;
    IF p_file_id IS NOT NULL THEN
      INSERT INTO public.gp_application_deck_files
        (id, application_id, original_file_name, storage_path, mime_type, file_size_bytes, checksum_sha256)
        VALUES (p_file_id, p_id, p_name, path, p_mime, p_bytes, p_checksum);
    END IF;
    UPDATE public.gp_application_answers SET deck_file_name = p_name, updated_at = now(),
      last_completed_step = CASE WHEN p_file_id IS NULL THEN least(last_completed_step, 2) ELSE last_completed_step END
      WHERE application_id = p_id;
  ELSIF p_kind IN ('company_logo','headshot') THEN
    UPDATE public.gp_application_profile_images SET is_current = false,
      replaced_at = CASE WHEN p_file_id IS NOT NULL THEN now() END,
      removed_at = CASE WHEN p_file_id IS NULL THEN now() END
      WHERE application_id = p_id AND image_type = p_kind AND is_current;
    IF p_file_id IS NOT NULL THEN
      INSERT INTO public.gp_application_profile_images
        (id, application_id, image_type, original_file_name, storage_path, mime_type, file_size_bytes, checksum_sha256)
        VALUES (p_file_id, p_id, p_kind, p_name, path, p_mime, p_bytes, p_checksum);
    END IF;
    UPDATE public.gp_application_answers SET updated_at = now(),
      company_logo_name = CASE WHEN p_kind = 'company_logo' THEN p_name ELSE company_logo_name END,
      headshot_name = CASE WHEN p_kind = 'headshot' THEN p_name ELSE headshot_name END
      WHERE application_id = p_id;
  ELSE
    RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Unknown attachment type.';
  END IF;
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.gp_form_set_file(uuid,text,uuid,text,text,bigint,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gp_form_set_file(uuid,text,uuid,text,text,bigint,text) TO service_role;

CREATE TRIGGER select_new_gp_intake_event AFTER INSERT ON public.events FOR EACH ROW EXECUTE FUNCTION select_new_gp_intake_event();

CREATE TRIGGER gp_firm_members_set_updated_at BEFORE UPDATE ON public.gp_firm_members FOR EACH ROW EXECUTE FUNCTION set_gp_firm_members_updated_at();

CREATE TRIGGER gp_application_activity_logs_append_only BEFORE DELETE OR UPDATE ON public.gp_application_activity_logs FOR EACH ROW EXECUTE FUNCTION prevent_gp_application_activity_log_changes();

NOTIFY pgrst, 'reload schema';

COMMIT;
