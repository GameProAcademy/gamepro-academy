-- GamePro Academy — core schema (identity, RBAC, catalog, translations, progress, pages, audit)
-- Conventions: uuid PKs, timestamptz, text + check constraints, every FK indexed, RLS on every table.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Enumerations as check-constrained text domains
-- ---------------------------------------------------------------------------
create domain public.locale_code as text
  check (value in ('pt-BR', 'en', 'es', 'fr', 'pt-PT'));

create domain public.translation_status as text
  check (value in ('untranslated', 'draft', 'in_review', 'published'));

create domain public.content_status as text
  check (value in ('draft', 'published', 'archived'));

-- ---------------------------------------------------------------------------
-- Identity & RBAC
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) <= 80),
  avatar_path text,
  preferred_locale public.locale_code not null default 'pt-BR',
  leaderboard_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Future SSO: maps a local user to an external identity (OIDC issuer + subject).
create table public.identity_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  issuer text not null,
  subject text not null,
  created_at timestamptz not null default now(),
  unique (issuer, subject)
);
create index identity_links_user_id_idx on public.identity_links (user_id);

create table public.roles (
  key text primary key check (key ~ '^[a-z_]{2,32}$'),
  label_pt text not null
);

create table public.permissions (
  key text primary key check (key ~ '^[a-z_.]{2,64}$'),
  description_pt text not null
);

create table public.role_permissions (
  role_key text not null references public.roles (key) on delete cascade,
  permission_key text not null references public.permissions (key) on delete cascade,
  primary key (role_key, permission_key)
);
create index role_permissions_permission_idx on public.role_permissions (permission_key);

create table public.user_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_key text not null references public.roles (key) on delete restrict,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role_key)
);
create index user_roles_role_idx on public.user_roles (role_key);
create index user_roles_granted_by_idx on public.user_roles (granted_by);

insert into public.roles (key, label_pt) values
  ('student', 'Aluno'),
  ('admin', 'Administrador'),
  ('instructor', 'Instrutor'),
  ('editor', 'Editor de conteúdo');

insert into public.permissions (key, description_pt) values
  ('courses.manage', 'Criar, editar e publicar cursos, módulos e aulas'),
  ('pages.manage', 'Criar, editar e publicar páginas'),
  ('users.manage', 'Gerenciar alunos, papéis e matrículas'),
  ('analytics.read', 'Ver métricas administrativas'),
  ('settings.manage', 'Alterar configurações da plataforma');

insert into public.role_permissions (role_key, permission_key) values
  ('admin', 'courses.manage'), ('admin', 'pages.manage'), ('admin', 'users.manage'),
  ('admin', 'analytics.read'), ('admin', 'settings.manage'),
  ('instructor', 'courses.manage'), ('instructor', 'analytics.read'),
  ('editor', 'courses.manage'), ('editor', 'pages.manage');

-- Server-side authorization helpers (called by the API with the secret key only).
create or replace function public.user_has_permission(p_user_id uuid, p_permission text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.role_permissions rp on rp.role_key = ur.role_key
    where ur.user_id = p_user_id and rp.permission_key = p_permission
  );
$$;
revoke execute on function public.user_has_permission(uuid, text) from public, anon, authenticated;

create or replace function public.user_has_any_role(p_user_id uuid, p_roles text[])
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur where ur.user_id = p_user_id and ur.role_key = any (p_roles)
  );
$$;
revoke execute on function public.user_has_any_role(uuid, text[]) from public, anon, authenticated;
grant execute on function public.user_has_any_role(uuid, text[]) to service_role;
grant execute on function public.user_has_permission(uuid, text) to service_role;

-- New auth user => profile + student role.
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  insert into public.user_roles (user_id, role_key) values (new.id, 'student') on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();


-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,64}$'),
  position integer not null default 0,
  names jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,96}$'),
  status public.content_status not null default 'draft',
  level text check (level in ('beginner', 'intermediate', 'advanced')),
  instructor_id uuid references public.profiles (id) on delete set null,
  cover_path text,
  certificate_enabled boolean not null default false,
  featured boolean not null default false,
  position integer not null default 0,
  source_system text,
  source_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_system, source_id)
);
create index courses_instructor_idx on public.courses (instructor_id);
create index courses_published_idx on public.courses (position) where status = 'published';
create trigger courses_touch before update on public.courses
  for each row execute function private.touch_updated_at();

create table public.course_categories (
  course_id uuid not null references public.courses (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  primary key (course_id, category_id)
);
create index course_categories_category_idx on public.course_categories (category_id);

create table public.course_translations (
  course_id uuid not null references public.courses (id) on delete cascade,
  locale public.locale_code not null,
  status public.translation_status not null default 'draft',
  title text not null check (char_length(title) between 1 and 200),
  description text,
  objectives text,
  prerequisites text,
  updated_at timestamptz not null default now(),
  primary key (course_id, locale)
);

create table public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  position integer not null,
  status public.content_status not null default 'draft',
  source_id text,
  created_at timestamptz not null default now(),
  unique (course_id, position) deferrable initially deferred
);

create table public.module_translations (
  module_id uuid not null references public.modules (id) on delete cascade,
  locale public.locale_code not null,
  status public.translation_status not null default 'draft',
  title text not null check (char_length(title) between 1 and 200),
  primary key (module_id, locale)
);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules (id) on delete cascade,
  position integer not null,
  status public.content_status not null default 'draft',
  required boolean not null default true,
  duration_seconds integer check (duration_seconds >= 0),
  allow_pdf_download boolean not null default false,
  source_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (module_id, position) deferrable initially deferred
);
create trigger lessons_touch before update on public.lessons
  for each row execute function private.touch_updated_at();

-- One row per lesson+locale: title, body, video, PDF, transcript, publication status.
create table public.lesson_translations (
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  locale public.locale_code not null,
  status public.translation_status not null default 'draft',
  title text not null check (char_length(title) between 1 and 200),
  description text,
  body_html text,
  transcript text,
  video_provider text check (video_provider in ('dailymotion', 'youtube', 'vimeo')),
  video_id text check (video_id ~ '^[A-Za-z0-9_-]{5,16}$'),
  pdf_path text,
  captions_path text,
  updated_at timestamptz not null default now(),
  primary key (lesson_id, locale),
  check ((video_provider is null) = (video_id is null))
);

create table public.lesson_attachments (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  locale public.locale_code,
  file_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 104857600),
  created_at timestamptz not null default now()
);
create index lesson_attachments_lesson_idx on public.lesson_attachments (lesson_id);

-- ---------------------------------------------------------------------------
-- Enrollment & progress
-- ---------------------------------------------------------------------------
create table public.enrollments (
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'revoked', 'completed')),
  enrolled_at timestamptz not null default now(),
  completed_at timestamptz,
  last_lesson_id uuid references public.lessons (id) on delete set null,
  last_accessed_at timestamptz,
  primary key (user_id, course_id)
);
create index enrollments_course_idx on public.enrollments (course_id);
create index enrollments_last_lesson_idx on public.enrollments (last_lesson_id);

create table public.lesson_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  position_seconds integer not null default 0 check (position_seconds >= 0),
  pdf_page integer check (pdf_page >= 1),
  completed_at timestamptz,
  -- Monotonic client sequence: stale or replayed writes are ignored (idempotency).
  client_seq bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index lesson_progress_lesson_idx on public.lesson_progress (lesson_id);

create table public.favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
create index favorites_lesson_idx on public.favorites (lesson_id);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete restrict,
  verification_code text not null unique default encode(extensions.gen_random_bytes(9), 'hex'),
  student_name text not null,
  course_title text not null,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  pdf_path text,
  unique (user_id, course_id)
);
create index certificates_course_idx on public.certificates (course_id);

-- ---------------------------------------------------------------------------
-- Page builder (structured JSON documents, validated by the API)
-- ---------------------------------------------------------------------------
create table public.pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-/]{1,120}$'),
  status public.content_status not null default 'draft',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pages_created_by_idx on public.pages (created_by);

create table public.page_translations (
  page_id uuid not null references public.pages (id) on delete cascade,
  locale public.locale_code not null,
  status public.translation_status not null default 'draft',
  title text not null,
  published_version_id uuid,
  primary key (page_id, locale)
);

create table public.page_versions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages (id) on delete cascade,
  locale public.locale_code not null,
  schema_version integer not null default 1,
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index page_versions_page_locale_idx on public.page_versions (page_id, locale, created_at desc);
create index page_versions_created_by_idx on public.page_versions (created_by);

alter table public.page_translations
  add constraint page_translations_published_version_fk
  foreign key (published_version_id) references public.page_versions (id) on delete set null;
create index page_translations_published_version_idx on public.page_translations (published_version_id);

-- ---------------------------------------------------------------------------
-- Operations
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_actor_idx on public.audit_logs (actor_id);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create table public.app_settings (
  key text primary key check (key ~ '^[a-z_.]{2,64}$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.identity_links enable row level security;
alter table public.roles enable row level security;
alter table public.permissions enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles enable row level security;
alter table public.categories enable row level security;
alter table public.courses enable row level security;
alter table public.course_categories enable row level security;
alter table public.course_translations enable row level security;
alter table public.modules enable row level security;
alter table public.module_translations enable row level security;
alter table public.lessons enable row level security;
alter table public.lesson_translations enable row level security;
alter table public.lesson_attachments enable row level security;
alter table public.enrollments enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.favorites enable row level security;
alter table public.certificates enable row level security;
alter table public.pages enable row level security;
alter table public.page_translations enable row level security;
alter table public.page_versions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.app_settings enable row level security;

-- All privileged writes (catalog, enrollments, pages, roles) go through the API, which
-- checks permissions server-side and uses the secret key. Clients only get the policies below.

-- Profiles: own row only.
create policy profiles_select_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy user_roles_select_own on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));

create policy roles_read on public.roles for select to authenticated using (true);

-- Public catalog: published content only.
create policy categories_read on public.categories for select to anon, authenticated using (true);

create policy courses_read_published on public.courses for select to anon, authenticated
  using (status = 'published');

create policy course_categories_read on public.course_categories for select to anon, authenticated
  using (true);

create policy course_translations_read on public.course_translations for select to anon, authenticated
  using (
    status = 'published'
    and exists (select 1 from public.courses c where c.id = course_id and c.status = 'published')
  );

create policy modules_read on public.modules for select to anon, authenticated
  using (
    status = 'published'
    and exists (select 1 from public.courses c where c.id = course_id and c.status = 'published')
  );
create policy module_translations_read on public.module_translations for select to anon, authenticated
  using (status = 'published');

-- Lesson metadata is visible for published lessons (syllabus); content needs enrollment.
create policy lessons_read on public.lessons for select to anon, authenticated
  using (status = 'published');

create policy lesson_translations_enrolled on public.lesson_translations for select to authenticated
  using (
    status = 'published'
    and exists (
      select 1
      from public.lessons l
      join public.modules m on m.id = l.module_id
      join public.enrollments e on e.course_id = m.course_id
      where l.id = lesson_id and l.status = 'published'
        and e.user_id = (select auth.uid()) and e.status in ('active', 'completed')
    )
  );

create policy lesson_attachments_enrolled on public.lesson_attachments for select to authenticated
  using (
    exists (
      select 1
      from public.lessons l
      join public.modules m on m.id = l.module_id
      join public.enrollments e on e.course_id = m.course_id
      where l.id = lesson_id and l.status = 'published'
        and e.user_id = (select auth.uid()) and e.status in ('active', 'completed')
    )
  );

-- Enrollments: students read their own; creation is an admin/API operation.
create policy enrollments_select_own on public.enrollments for select to authenticated
  using (user_id = (select auth.uid()));

-- Progress & favorites: strictly own rows.
create policy lesson_progress_select_own on public.lesson_progress for select to authenticated
  using (user_id = (select auth.uid()));
create policy favorites_own on public.favorites for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy certificates_own on public.certificates for select to authenticated
  using (user_id = (select auth.uid()));

-- Published page versions are public; drafts are staff-only via the API.
create policy pages_read_published on public.pages for select to anon, authenticated
  using (status = 'published');
create policy page_translations_read on public.page_translations for select to anon, authenticated
  using (status = 'published');
create policy page_versions_read_published on public.page_versions for select to anon, authenticated
  using (exists (select 1 from public.page_translations pt where pt.published_version_id = id));

-- identity_links, permissions, role_permissions, audit_logs, app_settings:
-- no client policies => only the server key (API) can access them.

-- ---------------------------------------------------------------------------
-- Public certificate verification without exposing the certificates table.
-- ---------------------------------------------------------------------------
create or replace function public.verify_certificate(p_code text)
returns table (student_name text, course_title text, issued_at timestamptz, valid boolean)
language sql stable security definer set search_path = ''
as $$
  select c.student_name, c.course_title, c.issued_at, c.revoked_at is null
  from public.certificates c
  where c.verification_code = p_code;
$$;
revoke execute on function public.verify_certificate(text) from public;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Progress writes: enrollment-checked, idempotent, last-writer-by-sequence.
-- ---------------------------------------------------------------------------
create or replace function public.save_lesson_progress(
  p_lesson_id uuid,
  p_position_seconds integer,
  p_client_seq bigint,
  p_completed boolean default false,
  p_pdf_page integer default null
)
returns public.lesson_progress
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_course uuid;
  v_row public.lesson_progress;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_position_seconds < 0 or p_client_seq < 0 then raise exception 'invalid input' using errcode = '22023'; end if;

  select m.course_id into v_course
  from public.lessons l join public.modules m on m.id = l.module_id
  join public.enrollments e on e.course_id = m.course_id
  where l.id = p_lesson_id and l.status = 'published'
    and e.user_id = v_uid and e.status in ('active', 'completed');
  if v_course is null then raise exception 'not enrolled' using errcode = '42501'; end if;

  insert into public.lesson_progress as lp (user_id, lesson_id, position_seconds, pdf_page, completed_at, client_seq)
  values (v_uid, p_lesson_id, p_position_seconds, p_pdf_page, case when p_completed then now() end, p_client_seq)
  on conflict (user_id, lesson_id) do update
    set position_seconds = excluded.position_seconds,
        pdf_page = coalesce(excluded.pdf_page, lp.pdf_page),
        completed_at = coalesce(lp.completed_at, excluded.completed_at),
        client_seq = excluded.client_seq,
        updated_at = now()
    where lp.client_seq < excluded.client_seq
  returning * into v_row;

  if not found then
    select * into v_row from public.lesson_progress where user_id = v_uid and lesson_id = p_lesson_id;
  end if;

  update public.enrollments
    set last_lesson_id = p_lesson_id, last_accessed_at = now()
    where user_id = v_uid and course_id = v_course;

  return v_row;
end;
$$;
revoke execute on function public.save_lesson_progress(uuid, integer, bigint, boolean, integer) from public, anon;
grant execute on function public.save_lesson_progress(uuid, integer, bigint, boolean, integer) to authenticated;

-- Course progress: only required, published lessons count.
create or replace view public.course_progress with (security_invoker = true) as
select e.user_id, e.course_id,
  count(l.id) filter (where l.required) as required_lessons,
  count(lp.completed_at) filter (where l.required) as completed_required,
  case when count(l.id) filter (where l.required) = 0 then 0
       else round(100.0 * count(lp.completed_at) filter (where l.required)
                  / count(l.id) filter (where l.required))::int end as percent
from public.enrollments e
join public.modules m on m.course_id = e.course_id and m.status = 'published'
join public.lessons l on l.module_id = m.id and l.status = 'published'
left join public.lesson_progress lp on lp.lesson_id = l.id and lp.user_id = e.user_id
group by e.user_id, e.course_id;

