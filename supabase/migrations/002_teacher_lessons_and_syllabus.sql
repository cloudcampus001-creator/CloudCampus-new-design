-- CloudCampus - Migration 002: register proof + teacher syllabus
-- Run once in Supabase Dashboard > SQL Editor.
--
-- SECURITY NOTE: these policies separate schools the same way 001 does, using
-- user_metadata, which a signed-in user can edit. They must move to
-- app_metadata together with the 001 policies.

-- One row per register saved, even when nobody was absent.
create table if not exists public.register_submissions (
  id            uuid primary key default gen_random_uuid(),
  school_id     int  not null,
  teacher_id    int  not null,
  class_id      int  not null,
  timetable_id  text not null,
  lesson_date   date not null,
  absent_count  int  not null default 0,
  created_at    timestamptz not null default now(),
  unique (timetable_id, lesson_date)
);

create table if not exists public.syllabus_chapters (
  id          uuid primary key default gen_random_uuid(),
  school_id   int  not null,
  teacher_id  int  not null,
  class_id    int  not null,
  subject     text not null,
  title       text not null,
  position    int  not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.syllabus_lessons (
  id          uuid primary key default gen_random_uuid(),
  school_id   int  not null,
  chapter_id  uuid not null references public.syllabus_chapters(id) on delete cascade,
  title       text not null,
  position    int  not null default 0,
  taught_at   timestamptz,
  created_at  timestamptz not null default now()
);

alter table public.register_submissions enable row level security;
alter table public.syllabus_chapters    enable row level security;
alter table public.syllabus_lessons     enable row level security;

do $$
declare t text;
begin
  foreach t in array array['register_submissions','syllabus_chapters','syllabus_lessons'] loop
    execute format('drop policy if exists %I on public.%I', t || '_own_school', t);
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (school_id = (auth.jwt() -> ''user_metadata'' ->> ''school_id'')::int
             or school_id = (auth.jwt() -> ''user_metadata'' ->> ''schoolId'')::int)
         with check (school_id = (auth.jwt() -> ''user_metadata'' ->> ''school_id'')::int
             or school_id = (auth.jwt() -> ''user_metadata'' ->> ''schoolId'')::int)',
      t || '_own_school', t);
  end loop;
end $$;
