-- 020_site_forms.sql (admin panel)
-- Website launch: admin-managed settings, dynamic forms, submissions inbox.
-- Tables are shared with the website (it reads settings/forms and INSERTS submissions with the service role).
-- Additive and idempotent.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------
-- 1. Website settings (app download links, launch messaging)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
  key         varchar(60) PRIMARY KEY,
  value       jsonb       NOT NULL,
  updated_by  uuid        NULL REFERENCES admin_users(id),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.site_settings (key, value) VALUES
  ('app_links', '{"customerApp":{"enabled":false,"android":"","ios":""},"workerApp":{"enabled":false,"android":"","ios":""}}'::jsonb),
  ('launch_messaging', '{"city":"Faisalabad","headline":"Now serving Faisalabad","subheadline":"Download the TaskLync app to check available services in your area.","availabilityNote":"Service availability is currently expanding across Faisalabad. Some services may not be available in every location yet.","unavailableNote":"If no professionals are available for a service in your area yet, the app will tell you. Please check again later."}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------
-- 2. Forms and fields
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.forms (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            varchar(60)  NOT NULL UNIQUE,
  kind            varchar(20)  NOT NULL CHECK (kind IN ('support', 'inquiry', 'careers')),
  title           varchar(120) NOT NULL,
  description     text         NULL,
  success_message text         NOT NULL,
  notify_email    varchar(254) NULL,
  meta            jsonb        NOT NULL DEFAULT '{}'::jsonb,
  is_active       boolean      NOT NULL DEFAULT true,
  sort_order      integer      NOT NULL DEFAULT 0,
  created_by      uuid         NULL REFERENCES admin_users(id),
  created_at      timestamptz  NOT NULL DEFAULT now(),
  updated_at      timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_forms_kind_active ON public.forms (kind, is_active, sort_order);

CREATE TABLE IF NOT EXISTS public.form_fields (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id     uuid         NOT NULL REFERENCES public.forms(id) ON DELETE CASCADE,
  name        varchar(40)  NOT NULL,
  label       varchar(100) NOT NULL,
  type        varchar(20)  NOT NULL CHECK (type IN ('text','email','tel','url','number','textarea','select')),
  required    boolean      NOT NULL DEFAULT false,
  placeholder varchar(200) NULL,
  help_text   varchar(300) NULL,
  options     jsonb        NOT NULL DEFAULT '[]'::jsonb,
  validation  jsonb        NOT NULL DEFAULT '{}'::jsonb,
  maps_to     varchar(20)  NULL CHECK (maps_to IS NULL OR maps_to IN ('name','email','phone','subject','category')),
  sort_order  integer      NOT NULL DEFAULT 0,
  UNIQUE (form_id, name)
);
CREATE INDEX IF NOT EXISTS idx_form_fields_form ON public.form_fields (form_id, sort_order);

-- ---------------------------------------------------------
-- 3. Submissions (website INSERTS, admin manages)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.form_submissions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id           uuid         NOT NULL REFERENCES public.forms(id) ON DELETE RESTRICT,
  data              jsonb        NOT NULL,
  field_labels      jsonb        NOT NULL DEFAULT '{}'::jsonb,
  submitter_name    varchar(255) NULL,
  submitter_email   varchar(255) NULL,
  submitter_phone   varchar(50)  NULL,
  subject           varchar(255) NULL,
  category          varchar(100) NULL,
  status            varchar(20)  NOT NULL DEFAULT 'new'
                    CHECK (status IN ('new','in_progress','resolved','closed',
                                      'reviewing','shortlisted','interview','offer','hired','rejected')),
  is_archived       boolean      NOT NULL DEFAULT false,
  archived_at       timestamptz  NULL,
  status_changed_at timestamptz  NULL,
  status_changed_by uuid         NULL REFERENCES admin_users(id),
  ip_address        varchar(50)  NULL,
  user_agent        varchar(500) NULL,
  created_at        timestamptz  NOT NULL DEFAULT now(),
  updated_at        timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_form_submissions_form_created
  ON public.form_submissions (form_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_form_submissions_open
  ON public.form_submissions (status, created_at DESC) WHERE NOT is_archived;
CREATE INDEX IF NOT EXISTS idx_form_submissions_data_trgm
  ON public.form_submissions USING gin ((data::text) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_form_submissions_name_trgm
  ON public.form_submissions USING gin (submitter_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_form_submissions_email_trgm
  ON public.form_submissions USING gin (submitter_email gin_trgm_ops);

-- Internal notes (never visible to the submitter)
CREATE TABLE IF NOT EXISTS public.form_submission_notes (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid         NOT NULL REFERENCES public.form_submissions(id) ON DELETE CASCADE,
  admin_id      uuid         NULL REFERENCES admin_users(id),
  admin_email   varchar(255) NOT NULL,
  note          text         NOT NULL,
  created_at    timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_form_submission_notes_sub
  ON public.form_submission_notes (submission_id, created_at DESC);

-- ---------------------------------------------------------
-- 4. RLS: no policies = no access with the anon key. The website uses the service role, admin the postgres role.
-- ---------------------------------------------------------
ALTER TABLE public.site_settings          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.forms                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_fields            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_submissions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.form_submission_notes  ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------
-- 5. Seed: the previous hard-coded contact forms + a founding-team careers form.
--    Fields are only inserted for forms created by THIS statement (re-runs never resurrect deleted fields).
--    Notification emails keep your current routing. Check them in Admin > Forms (note .com vs .pk).
-- ---------------------------------------------------------
WITH new_forms AS (
  INSERT INTO public.forms (slug, kind, title, description, success_message, notify_email, meta, sort_order)
  VALUES
    ('support', 'support', 'Support',
     'Questions about your account, a booking, or a refund',
     'We have received your request and will respond shortly.',
     'quickbite234@gmail.com', '{}'::jsonb, 10),
    ('press', 'inquiry', 'Press',
     'Media coverage, interviews, and asset requests',
     'We have received your request and will respond shortly.',
     'press@tasklync.com', '{}'::jsonb, 20),
    ('partnerships', 'inquiry', 'Partnerships',
     'Insurance, real estate, and property management partnerships',
     'We have received your request and will respond shortly.',
     'partnerships@tasklync.com', '{}'::jsonb, 30),
    ('professional', 'inquiry', 'Professional onboarding',
     'Questions about joining the platform as a service professional',
     'We have received your request and will respond shortly.',
     'onboarding@tasklync.com', '{}'::jsonb, 40),
    ('founding-team', 'careers', 'Founding team application',
     'We are building TaskLync and looking for talented, ambitious people who want to become part of an early-stage startup. Tell us about yourself and where you would like to contribute.',
     'Thank you for applying. We read every application and will get in touch if there is a fit.',
     NULL, '{"department":"Founding team","location":"Faisalabad / Remote"}'::jsonb, 10)
  ON CONFLICT (slug) DO NOTHING
  RETURNING id, slug
)
INSERT INTO public.form_fields
  (form_id, name, label, type, required, placeholder, help_text, options, validation, maps_to, sort_order)
SELECT f.id, v.name, v.label, v.type, v.required::boolean, v.placeholder, v.help_text,
       v.options::jsonb, v.validation::jsonb, v.maps_to, v.sort_order::int
FROM (VALUES
  -- support
  ('support','name','Your name','text','true','Full name',NULL,'[]','{"minLength":2,"maxLength":100}','name','10'),
  ('support','email','Email address','email','true','you@example.com',NULL,'[]','{}','email','20'),
  ('support','subject','Subject','text','true','e.g. Booking question',NULL,'[]','{"maxLength":150}','subject','30'),
  ('support','category','Category','select','true',NULL,NULL,'["Booking or service issue","Account or login","Payment or refund","Professional or worker question","Other"]','{}','category','40'),
  ('support','message','Message','textarea','true','Describe your issue in detail',NULL,'[]','{"minLength":10,"maxLength":3000}',NULL,'50'),
  -- press
  ('press','name','Your name','text','true','Full name',NULL,'[]','{"minLength":2,"maxLength":100}','name','10'),
  ('press','publication','Publication or outlet','text','true','e.g. Dawn, ProPakistani',NULL,'[]','{}',NULL,'20'),
  ('press','email','Email address','email','true','you@publication.com',NULL,'[]','{}','email','30'),
  ('press','deadline','Deadline (if applicable)','text','false','e.g. Friday 5pm',NULL,'[]','{"maxLength":100}',NULL,'40'),
  ('press','message','What are you working on?','textarea','true','Brief description of the story or angle',NULL,'[]','{"minLength":10,"maxLength":3000}',NULL,'50'),
  -- partnerships
  ('partnerships','name','Your name','text','true','Full name',NULL,'[]','{"minLength":2,"maxLength":100}','name','10'),
  ('partnerships','company','Company name','text','true','Organisation you represent',NULL,'[]','{}',NULL,'20'),
  ('partnerships','role','Your role','text','true','e.g. Head of Partnerships, CEO',NULL,'[]','{}',NULL,'30'),
  ('partnerships','email','Email address','email','true','you@company.com',NULL,'[]','{}','email','40'),
  ('partnerships','partnership_type','Partnership type','text','true','e.g. Insurance, real estate, property management',NULL,'[]','{}',NULL,'50'),
  ('partnerships','message','Tell us about the opportunity','textarea','true','What does the partnership look like from your side?',NULL,'[]','{"minLength":10,"maxLength":3000}',NULL,'60'),
  -- professional onboarding
  ('professional','name','Your name','text','true','Full name',NULL,'[]','{"minLength":2,"maxLength":100}','name','10'),
  ('professional','email','Email address','email','true','you@example.com',NULL,'[]','{}','email','20'),
  ('professional','trade','Trade or service type','text','true','e.g. Electrician, plumber',NULL,'[]','{}',NULL,'30'),
  ('professional','message','Your question','textarea','true','What do you need to know before applying?',NULL,'[]','{"minLength":10,"maxLength":3000}',NULL,'40'),
  -- careers: founding team
  ('founding-team','full_name','Full name','text','true','Your full name',NULL,'[]','{"minLength":2,"maxLength":100}','name','10'),
  ('founding-team','email','Email address','email','true','you@example.com',NULL,'[]','{}','email','20'),
  ('founding-team','phone','Phone number','tel','false','+92 300 0000000',NULL,'[]','{}','phone','30'),
  ('founding-team','area_of_interest','Area of interest','select','true',NULL,'Where would you like to contribute?','["Engineering","Product and design","Operations","Marketing and growth","Customer support","Sales and partnerships","Other"]','{}','category','40'),
  ('founding-team','experience_level','Experience level','select','false',NULL,NULL,'["Student or fresher","1 to 3 years","3 to 5 years","5+ years"]','{}',NULL,'50'),
  ('founding-team','skills','Relevant skills','textarea','false','e.g. React, Node.js, customer support, field operations',NULL,'[]','{"maxLength":1000}',NULL,'60'),
  ('founding-team','linkedin','LinkedIn profile','url','false','linkedin.com/in/your-name',NULL,'[]','{}',NULL,'70'),
  ('founding-team','portfolio','GitHub or portfolio','url','false','github.com/your-name',NULL,'[]','{}',NULL,'80'),
  ('founding-team','introduction','Why do you want to join TaskLync?','textarea','true','A short introduction about you and what you want to build with us',NULL,'[]','{"minLength":30,"maxLength":3000}',NULL,'90')
) AS v(slug, name, label, type, required, placeholder, help_text, options, validation, maps_to, sort_order)
JOIN new_forms f ON f.slug = v.slug;

-- PostgREST (used by the website through supabase-js) must learn about the new tables.
NOTIFY pgrst, 'reload schema';