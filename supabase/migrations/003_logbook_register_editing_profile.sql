-- CloudCampus - Migration 003: logbook fix, register editing, teacher profile
-- Run once in Supabase Dashboard > SQL Editor, after 002.

-- The app records whether the logbook was signed on campus.
alter table public.e_logbook_entries
  add column if not exists geo_verified boolean not null default false;

-- Which absence rows each register created, so it can be edited later.
alter table public.register_submissions
  add column if not exists absences jsonb;

create table if not exists public.teacher_profiles (
  teacher_id  int primary key,
  school_id   int not null,
  bio         text,
  phone       text,
  avatar      text,   -- small JPEG as a data URL
  updated_at  timestamptz not null default now()
);

alter table public.teacher_profiles enable row level security;

drop policy if exists teacher_profiles_own_school on public.teacher_profiles;
create policy teacher_profiles_own_school on public.teacher_profiles for all to authenticated
  using (school_id = (auth.jwt() -> 'user_metadata' ->> 'school_id')::int
      or school_id = (auth.jwt() -> 'user_metadata' ->> 'schoolId')::int)
  with check (school_id = (auth.jwt() -> 'user_metadata' ->> 'school_id')::int
      or school_id = (auth.jwt() -> 'user_metadata' ->> 'schoolId')::int);

notify pgrst, 'reload schema';
