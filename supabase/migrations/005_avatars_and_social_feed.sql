-- Profile pictures for everyone, and the Community social feed.
-- Safe to run more than once. Works whether or not 004 was run.

create or replace function public.cc_school() returns int language sql stable as $$
  select coalesce(auth.jwt() -> 'user_metadata' ->> 'school_id',
                  auth.jwt() -> 'user_metadata' ->> 'schoolId')::int
$$;

create table if not exists public.user_avatars (
  school_id  int  not null,
  user_key   text not null,
  avatar     text not null check (char_length(avatar) < 200000),
  updated_at timestamptz not null default now(),
  primary key (school_id, user_key)
);

create table if not exists public.feed_posts (
  id          bigint generated always as identity primary key,
  school_id   int  not null,
  author_key  text not null,
  author_name text not null,
  author_role text not null,
  kind        text not null default 'post'   check (kind in ('post', 'story')),
  audience    text not null default 'school' check (audience in ('school', 'class', 'staff')),
  class_id    text,
  body        text not null default '' check (char_length(body) <= 5000),
  media       jsonb not null default '[]',
  shared_ref  text,
  created_at  timestamptz not null default now(),
  edited_at   timestamptz
);
create index if not exists feed_posts_recent on public.feed_posts (school_id, kind, created_at desc);

-- post_key is "p:<post id>" or "n:<announcement id>".
create table if not exists public.feed_post_reactions (
  post_key  text not null,
  user_key  text not null,
  school_id int  not null,
  reaction  text not null check (reaction in ('like', 'love', 'haha', 'wow', 'sad', 'clap')),
  primary key (school_id, post_key, user_key)
);

create table if not exists public.feed_post_comments (
  id         bigint generated always as identity primary key,
  post_key   text not null,
  parent_id  bigint references public.feed_post_comments (id) on delete cascade,
  school_id  int  not null,
  user_key   text not null,
  user_name  text not null,
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists feed_post_comments_post on public.feed_post_comments (school_id, post_key);

create table if not exists public.feed_comment_likes (
  comment_id bigint not null references public.feed_post_comments (id) on delete cascade,
  user_key   text not null,
  school_id  int  not null,
  primary key (comment_id, user_key)
);

do $$
declare t text;
begin
  foreach t in array array['user_avatars', 'feed_posts', 'feed_post_reactions', 'feed_post_comments', 'feed_comment_likes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_own_school', t);
    execute format('create policy %I on public.%I for all to authenticated using (school_id = public.cc_school()) with check (school_id = public.cc_school())', t || '_own_school', t);
  end loop;
end $$;

-- Staff posts stay hidden from parent accounts.
drop policy if exists feed_posts_staff_only on public.feed_posts;
create policy feed_posts_staff_only on public.feed_posts as restrictive for select to authenticated
  using (audience <> 'staff' or coalesce(auth.jwt() -> 'user_metadata' ->> 'role', '') <> 'parent');

-- Keep the photos teachers have already uploaded.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'teacher_profiles' and column_name = 'avatar') then
    insert into public.user_avatars (school_id, user_key, avatar)
    select t.school_id, 'teacher:' || p.teacher_id, p.avatar
    from public.teacher_profiles p join public.teachers t on t.id::text = p.teacher_id::text
    where p.avatar is not null and char_length(p.avatar) < 200000
    on conflict do nothing;
  end if;
end $$;

-- Photos and videos posted in the feed.
insert into storage.buckets (id, name, public, file_size_limit)
values ('feed_media', 'feed_media', true, 26214400)
on conflict (id) do nothing;

drop policy if exists feed_media_upload on storage.objects;
create policy feed_media_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'feed_media' and (storage.foldername(name))[1] = public.cc_school()::text);
drop policy if exists feed_media_delete on storage.objects;
create policy feed_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'feed_media' and (storage.foldername(name))[1] = public.cc_school()::text);

-- Live "new posts" notice.
do $$
begin
  alter publication supabase_realtime add table public.feed_posts;
exception when duplicate_object or undefined_object then null;
end $$;

notify pgrst, 'reload schema';
