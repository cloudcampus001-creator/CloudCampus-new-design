-- Likes, shares and comments on the Community feed.
create table if not exists public.feed_reactions (
  notification_id text not null,
  user_key        text not null,
  kind            text not null check (kind in ('like', 'share')),
  school_id       int  not null,
  created_at      timestamptz not null default now(),
  primary key (notification_id, user_key, kind)
);

create table if not exists public.feed_comments (
  id              bigint generated always as identity primary key,
  notification_id text not null,
  school_id       int  not null,
  user_key        text not null,
  user_name       text not null,
  body            text not null check (char_length(body) between 1 and 500),
  created_at      timestamptz not null default now()
);
create index if not exists feed_comments_post on public.feed_comments (notification_id);

alter table public.feed_reactions enable row level security;
alter table public.feed_comments  enable row level security;

drop policy if exists feed_reactions_own_school on public.feed_reactions;
create policy feed_reactions_own_school on public.feed_reactions for all to authenticated
  using (school_id = (auth.jwt() -> 'user_metadata' ->> 'school_id')::int
      or school_id = (auth.jwt() -> 'user_metadata' ->> 'schoolId')::int)
  with check (school_id = (auth.jwt() -> 'user_metadata' ->> 'school_id')::int
      or school_id = (auth.jwt() -> 'user_metadata' ->> 'schoolId')::int);

drop policy if exists feed_comments_own_school on public.feed_comments;
create policy feed_comments_own_school on public.feed_comments for all to authenticated
  using (school_id = (auth.jwt() -> 'user_metadata' ->> 'school_id')::int
      or school_id = (auth.jwt() -> 'user_metadata' ->> 'schoolId')::int)
  with check (school_id = (auth.jwt() -> 'user_metadata' ->> 'school_id')::int
      or school_id = (auth.jwt() -> 'user_metadata' ->> 'schoolId')::int);

notify pgrst, 'reload schema';
