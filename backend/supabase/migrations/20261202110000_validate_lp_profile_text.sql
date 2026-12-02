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
