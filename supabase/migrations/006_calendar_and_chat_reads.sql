-- School calendar, personal calendars and chat read markers.
-- Run after 005. Safe to run more than once.

create or replace function public.cc_role() returns text language sql stable as $$
  select replace(coalesce(auth.jwt() -> 'user_metadata' ->> 'role', ''), '-', '_')
$$;
create or replace function public.cc_user_key() returns text language sql stable as $$
  select public.cc_role() || ':' || coalesce(auth.jwt() -> 'user_metadata' ->> 'userId', '')
$$;

-- Managed by the administrator, seen by everyone it is addressed to.
create table if not exists public.school_events (
  id               bigint generated always as identity primary key,
  school_id        int  not null,
  title            text not null check (char_length(title) between 1 and 160),
  kind             text not null check (kind in ('public', 'holiday', 'activity', 'exam', 'meeting', 'deadline')),
  start_date       date not null,
  end_date         date not null,
  start_time       time,
  end_time         time,
  location         text not null default '',
  notes            text not null default '',
  audience         text not null default 'all' check (audience in ('all', 'staff', 'teachers', 'parents', 'classes')),
  class_ids        text[] not null default '{}',
  repeat           text not null default 'none' check (repeat in ('none', 'daily', 'weekly', 'monthly', 'yearly')),
  weekdays         int[] not null default '{}',
  repeat_until     date,
  skip_dates       date[] not null default '{}',
  suspends_classes boolean not null default false,
  created_at       timestamptz not null default now(),
  check (end_date >= start_date)
);
create index if not exists school_events_school on public.school_events (school_id, start_date);

-- Private to the account that created them.
create table if not exists public.personal_events (
  id             bigint generated always as identity primary key,
  school_id      int  not null,
  owner_key      text not null,
  title          text not null check (char_length(title) between 1 and 160),
  kind           text not null default 'event' check (kind in ('event', 'task', 'reminder', 'note')),
  color          text not null default '#2563eb',
  start_date     date not null,
  end_date       date not null,
  start_time     time,
  end_time       time,
  location       text not null default '',
  notes          text not null default '',
  repeat         text not null default 'none' check (repeat in ('none', 'daily', 'weekly', 'monthly', 'yearly')),
  weekdays       int[] not null default '{}',
  repeat_until   date,
  skip_dates     date[] not null default '{}',
  done_dates     date[] not null default '{}',
  remind_minutes int,
  created_at     timestamptz not null default now(),
  check (end_date >= start_date)
);
create index if not exists personal_events_owner on public.personal_events (school_id, owner_key);

create table if not exists public.calendar_settings (
  school_id   int primary key,
  school_days int[] not null default '{1,2,3,4,5}'  -- 0 = Sunday
);

create table if not exists public.chat_reads (
  school_id       int  not null,
  conversation_id text not null,
  user_key        text not null,
  last_read_at    timestamptz not null default now(),
  primary key (school_id, conversation_id, user_key)
);

alter table public.school_events     enable row level security;
alter table public.personal_events   enable row level security;
alter table public.calendar_settings enable row level security;
alter table public.chat_reads        enable row level security;

drop policy if exists school_events_read on public.school_events;
create policy school_events_read on public.school_events for select to authenticated
  using (school_id = public.cc_school() and (audience not in ('staff', 'teachers') or public.cc_role() <> 'parent'));
drop policy if exists school_events_manage on public.school_events;
create policy school_events_manage on public.school_events for all to authenticated
  using (school_id = public.cc_school() and public.cc_role() = 'administrator')
  with check (school_id = public.cc_school() and public.cc_role() = 'administrator');

drop policy if exists personal_events_own on public.personal_events;
create policy personal_events_own on public.personal_events for all to authenticated
  using (school_id = public.cc_school() and owner_key = public.cc_user_key())
  with check (school_id = public.cc_school() and owner_key = public.cc_user_key());

drop policy if exists calendar_settings_read on public.calendar_settings;
create policy calendar_settings_read on public.calendar_settings for select to authenticated
  using (school_id = public.cc_school());
drop policy if exists calendar_settings_manage on public.calendar_settings;
create policy calendar_settings_manage on public.calendar_settings for all to authenticated
  using (school_id = public.cc_school() and public.cc_role() = 'administrator')
  with check (school_id = public.cc_school() and public.cc_role() = 'administrator');

drop policy if exists chat_reads_own on public.chat_reads;
create policy chat_reads_own on public.chat_reads for all to authenticated
  using (school_id = public.cc_school() and user_key = public.cc_user_key())
  with check (school_id = public.cc_school() and user_key = public.cc_user_key());

notify pgrst, 'reload schema';
