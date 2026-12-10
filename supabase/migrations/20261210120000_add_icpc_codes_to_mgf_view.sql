-- Expose normalized ICPC-2 codes on consultations_mgf so they can be filtered.
-- Entries are stored as "K86 - Description" (form/import) or bare "K86" (seed);
-- the *_codes text[] columns keep only the leading code, so a filter can use
-- array containment (all selected codes present) regardless of the format.

DROP VIEW IF EXISTS "public"."consultations_mgf";

CREATE VIEW "public"."consultations_mgf"
WITH (security_invoker = true) AS
 SELECT c.id,
    c.user_id,
    c.specialty_year,
    c.age,
    c.age_unit,
    CASE c.age_unit
      WHEN 'days'   THEN c.age / 365.25
      WHEN 'weeks'  THEN c.age / 52.1429
      WHEN 'months' THEN c.age / 12.0
      ELSE c.age::float
    END AS age_years,
    c.date,
    c.sex,
    c.process_number,
    c.autonomy,
    c.location,
    c.favorite,
    (c.details ->> 'type'::text) AS type,
    ((c.details ->> 'presential'::text))::boolean AS presential,
    (c.details ->> 'smoker'::text) AS smoker,
    ((c.details ->> 'vaccination_plan'::text))::boolean AS vaccination_plan,
    (c.details ->> 'family_type'::text) AS family_type,
    (c.details ->> 'school_level'::text) AS school_level,
    (c.details ->> 'professional_situation'::text) AS professional_situation,
    ((c.details ->> 'alcohol'::text))::boolean AS alcohol,
    ((c.details ->> 'drugs'::text))::boolean AS drugs,
    c.details,
    c.created_at,
    c.updated_at,
    ARRAY(
      SELECT substring(e FROM '^[A-Z][0-9]{2}')
      FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(c.details -> 'diagnosis') = 'array'
             THEN c.details -> 'diagnosis' ELSE '[]'::jsonb END
      ) AS e
      WHERE e ~ '^[A-Z][0-9]{2}'
    ) AS diagnosis_codes,
    ARRAY(
      SELECT substring(e FROM '^[A-Z][0-9]{2}')
      FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(c.details -> 'new_diagnosis') = 'array'
             THEN c.details -> 'new_diagnosis' ELSE '[]'::jsonb END
      ) AS e
      WHERE e ~ '^[A-Z][0-9]{2}'
    ) AS new_diagnosis_codes,
    ARRAY(
      SELECT substring(e FROM '^[A-Z][0-9]{2}')
      FROM jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(c.details -> 'problems') = 'array'
             THEN c.details -> 'problems' ELSE '[]'::jsonb END
      ) AS e
      WHERE e ~ '^[A-Z][0-9]{2}'
    ) AS problems_codes
   FROM (public.consultations c
     JOIN public.specialties s ON ((s.id = c.specialty_id)))
  WHERE (s.code = 'mgf'::text);

ALTER VIEW public.consultations_mgf OWNER TO postgres;

REVOKE ALL ON TABLE public.consultations_mgf FROM anon;
REVOKE ALL ON TABLE public.consultations_mgf FROM authenticated;
GRANT SELECT ON TABLE public.consultations_mgf TO authenticated;
