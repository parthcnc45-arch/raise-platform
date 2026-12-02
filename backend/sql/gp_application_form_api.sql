-- Apply after gp_application_form_only.sql. Only the backend service role may call these RPCs.
BEGIN;

GRANT SELECT, INSERT, UPDATE ON public.gp_application_answers,
  public.gp_application_deck_files, public.gp_application_profile_images TO service_role;
GRANT SELECT, INSERT, DELETE ON public.gp_application_funds,
  public.gp_application_portfolio_companies TO service_role;

INSERT INTO storage.buckets (id, name, public) VALUES
  ('gp-application-decks', 'gp-application-decks', false),
  ('gp-application-profile-images', 'gp-application-profile-images', false)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM storage.buckets
      WHERE id IN ('gp-application-decks', 'gp-application-profile-images') AND public IS TRUE) THEN
    RAISE EXCEPTION 'GP application storage buckets must be private.';
  END IF;
END;
$$;

-- Serialize edits, file replacements, and submission on the same application.
CREATE OR REPLACE FUNCTION public.gp_form_lock(p_id uuid)
RETURNS timestamptz LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  submitted timestamptz;
BEGIN
  SELECT submitted_at INTO submitted FROM public.gp_applications
    WHERE id = p_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'PT404', MESSAGE = 'Application not found.'; END IF;
  RETURN submitted;
END;
$$;

-- Run the same completion checks both on Save & Continue and on final submission.
CREATE OR REPLACE FUNCTION public.gp_form_validate(p_id uuid, p_step integer)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  a public.gp_application_answers%ROWTYPE;
  shares text[];
  themes text[];
  row_count integer;
  summary_text text;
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
    IF a.publish_option = 'Yes' THEN
      IF regexp_count(coalesce(a.headline, ''), '[^[:space:] ]+') NOT BETWEEN 1 AND 22 THEN
        RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Provide a headline of 1 to 22 words.';
      END IF;
      summary_text := regexp_replace(coalesce(a.executive_summary, ''), '</?(p|div|br|li|ul|ol|blockquote)\y[^>]*>', ' ', 'gi');
      summary_text := regexp_replace(summary_text, '<[^>]+>', '', 'g');
      summary_text := regexp_replace(summary_text, '&(nbsp|#0*160|#x0*a0);', ' ', 'gi');
      IF regexp_count(summary_text, '[^[:space:] ]+') NOT BETWEEN 1 AND 250 THEN
        RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Provide an executive summary of 1 to 250 words.';
      END IF;
    END IF;
    IF a.publish_option IS NULL OR a.publish_option NOT IN ('Yes','No')
      OR (a.publish_option = 'Yes' AND (num_nulls(a.headline,a.share_deck,a.allow_performance) > 0
          OR a.share_deck NOT IN ('Yes','No') OR a.allow_performance NOT IN ('Yes','No'))) THEN
      RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Complete the publication choice, headline and sharing permissions in step 5.';
    END IF;
  END CASE;
END;
$$;

CREATE OR REPLACE FUNCTION public.gp_form_save_step(p_id uuid, p_step integer, p_complete boolean, p_answers json, p_rows json)
RETURNS integer LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  progress integer;
  incoming public.gp_application_answers%ROWTYPE;
BEGIN
  PERFORM public.gp_form_lock(p_id);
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
$$;

CREATE OR REPLACE FUNCTION public.gp_form_submit(p_id uuid)
RETURNS TABLE(reference text, submitted_at timestamptz, opted_in boolean, already_submitted boolean)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  already boolean := public.gp_form_lock(p_id) IS NOT NULL;
  step integer;
BEGIN
  IF TRUE THEN
    IF NOT EXISTS (SELECT FROM public.gp_application_answers WHERE application_id = p_id AND last_completed_step = 5) THEN
      RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Complete all five steps before submitting.';
    END IF;
    FOR step IN 1..5 LOOP PERFORM public.gp_form_validate(p_id, step); END LOOP;
    UPDATE public.gp_applications app SET
      submitted_at = coalesce(app.submitted_at, now()), updated_at = now(),
      submission_reference = coalesce(app.submission_reference, 'RAISE-' || to_char(now(),'YYYY') || '-' || upper(app.id::text)),
      lp_opted_in = (a.publish_option = 'Yes')
    FROM public.gp_application_answers a WHERE app.id = p_id AND a.application_id = app.id;
  END IF;
  RETURN QUERY SELECT app.submission_reference, app.submitted_at, app.lp_opted_in, already
    FROM public.gp_applications app WHERE app.id = p_id;
END;
$$;

-- A null file ID removes the current attachment. Replacements retain metadata history.
CREATE OR REPLACE FUNCTION public.gp_form_set_file(p_id uuid, p_kind text, p_file_id uuid,
  p_name text, p_mime text, p_bytes bigint, p_checksum text)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  path text := p_id::text || '/' || p_file_id::text;
BEGIN
  PERFORM public.gp_form_lock(p_id);
  INSERT INTO public.gp_application_answers (application_id) VALUES (p_id) ON CONFLICT DO NOTHING;
  IF p_kind = 'deck' THEN
    IF p_file_id IS NULL AND EXISTS (SELECT FROM public.gp_applications WHERE id = p_id AND submitted_at IS NOT NULL) THEN
      RAISE EXCEPTION USING ERRCODE = 'PT422', MESSAGE = 'Use Replace to change the deck on a submitted application.';
    END IF;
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
$$;

REVOKE ALL ON FUNCTION public.gp_form_lock(uuid),
  public.gp_form_validate(uuid, integer),
  public.gp_form_save_step(uuid, integer, boolean, json, json),
  public.gp_form_submit(uuid),
  public.gp_form_set_file(uuid, text, uuid, text, text, bigint, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gp_form_lock(uuid),
  public.gp_form_validate(uuid, integer),
  public.gp_form_save_step(uuid, integer, boolean, json, json),
  public.gp_form_submit(uuid),
  public.gp_form_set_file(uuid, text, uuid, text, text, bigint, text)
  TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
