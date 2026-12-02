BEGIN;

CREATE OR REPLACE FUNCTION public.gp_form_save_step(p_id uuid, p_step integer, p_complete boolean, p_answers json, p_rows json)
RETURNS integer LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  progress integer;
  incoming public.gp_application_answers%ROWTYPE;
BEGIN
  PERFORM public.gp_form_lock(p_id);
  IF EXISTS (SELECT FROM public.gp_applications WHERE id = p_id AND submitted_at IS NOT NULL AND lp_opted_in IS DISTINCT FROM false) THEN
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
$$;

CREATE OR REPLACE FUNCTION public.gp_form_submit(p_id uuid)
RETURNS TABLE(reference text, submitted_at timestamptz, opted_in boolean, already_submitted boolean)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  already boolean := public.gp_form_lock(p_id) IS NOT NULL;
  step integer;
BEGIN
  IF NOT already OR EXISTS (SELECT FROM public.gp_applications WHERE id = p_id AND lp_opted_in IS FALSE) THEN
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
  IF EXISTS (SELECT FROM public.gp_applications WHERE id = p_id AND submitted_at IS NOT NULL AND lp_opted_in IS DISTINCT FROM false) THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'This application has already been submitted.';
  END IF;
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

COMMIT;
