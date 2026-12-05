-- BITS website: Supabase schema, Row Level Security and Storage policies.
-- Paste this whole file into Supabase -> SQL Editor -> New query -> Run. It is safe to run more than once.
--
-- Editors are users with a row in public.admins. The FIRST editor is added by hand (see the end of this file);
-- after that, new editors request access in the app and an existing editor approves them.

-- ─── Tables ───────────────────────────────────────────────────────────────────

create table if not exists public.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  email    text not null,
  name     text,
  added_by text,
  added_at timestamptz not null default now()
);

create table if not exists public.access_requests (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  name       text,
  status     text not null default 'pending' check (status in ('pending', 'approved', 'denied')),
  created_at timestamptz not null default now(),
  decided_by text,
  decided_at timestamptz
);

create table if not exists public.articles (
  id           uuid primary key default gen_random_uuid(),
  title        text not null default '',
  category     text not null default '',
  author       text not null default '',
  description  text not null default '',
  status       text not null default 'draft' check (status in ('draft', 'published')),
  cover_image  text,
  editor_state jsonb,
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.events (
  id          uuid primary key default gen_random_uuid(),
  title       text not null default '',
  description text not null default '',
  starts_at   timestamptz,
  ends_at     timestamptz,
  location    text not null default '',
  cover_image text not null default '',
  article_id  text not null default '',
  activity_id text not null default '',
  featured    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Key/value settings: key 'recruitment' and key 'access'.
create table if not exists public.site_settings (
  key        text primary key,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists articles_status_idx on public.articles (status);

-- ─── Helpers ──────────────────────────────────────────────────────────────────

create or replace function public.is_editor() returns boolean
language sql security definer set search_path = public stable
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;

-- True when the signed-in user's email address has been confirmed (always true for Google sign-in).
create or replace function public.email_is_verified() returns boolean
language sql security definer set search_path = public, auth stable
as $$ select exists (select 1 from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null) $$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

drop trigger if exists articles_touch on public.articles;
create trigger articles_touch before update on public.articles for each row execute function public.touch_updated_at();
drop trigger if exists events_touch on public.events;
create trigger events_touch before update on public.events for each row execute function public.touch_updated_at();

-- ─── Row Level Security ───────────────────────────────────────────────────────

alter table public.admins          enable row level security;
alter table public.access_requests enable row level security;
alter table public.articles        enable row level security;
alter table public.events          enable row level security;
alter table public.site_settings   enable row level security;

-- admins: nobody writes directly. Rows are created by resolve_access_request() and removed by remove_editor().
drop policy if exists "admins: read own or editor" on public.admins;
create policy "admins: read own or editor" on public.admins
  for select using (user_id = auth.uid() or public.is_editor());

-- access_requests: a signed-in person with a verified email asks for access; editors review.
drop policy if exists "requests: read own or editor" on public.access_requests;
create policy "requests: read own or editor" on public.access_requests
  for select using (user_id = auth.uid() or public.is_editor());

drop policy if exists "requests: create own" on public.access_requests;
create policy "requests: create own" on public.access_requests
  for insert with check (
    user_id = auth.uid()
    and status = 'pending'
    and public.email_is_verified()
    and lower(email) = lower(auth.jwt() ->> 'email')
    and not public.is_editor()
  );

drop policy if exists "requests: delete own or editor" on public.access_requests;
create policy "requests: delete own or editor" on public.access_requests
  for delete using (user_id = auth.uid() or public.is_editor());

-- articles: the public reads PUBLISHED articles only. Drafts are visible to editors only.
drop policy if exists "articles: read published or editor" on public.articles;
create policy "articles: read published or editor" on public.articles
  for select using (status = 'published' or public.is_editor());

drop policy if exists "articles: editors write" on public.articles;
create policy "articles: editors write" on public.articles
  for all using (public.is_editor()) with check (public.is_editor());

-- events and site_settings: public to read, editor-only to change.
drop policy if exists "events: public read" on public.events;
create policy "events: public read" on public.events for select using (true);
drop policy if exists "events: editors write" on public.events;
create policy "events: editors write" on public.events
  for all using (public.is_editor()) with check (public.is_editor());

drop policy if exists "settings: public read" on public.site_settings;
create policy "settings: public read" on public.site_settings for select using (true);
drop policy if exists "settings: editors write" on public.site_settings;
create policy "settings: editors write" on public.site_settings
  for all using (public.is_editor()) with check (public.is_editor());

-- ─── Functions that replace Firestore's atomic batches ────────────────────────

-- Approve or decline a pending request. Approving also makes the person an editor, in one transaction.
create or replace function public.resolve_access_request(req_id uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.access_requests;
  me text := auth.jwt() ->> 'email';
begin
  if not public.is_editor() then raise exception 'Only editors can do this' using errcode = '42501'; end if;
  select * into r from public.access_requests where user_id = req_id and status = 'pending';
  if not found then raise exception 'There is no pending request for this person'; end if;
  update public.access_requests
     set status = case when approve then 'approved' else 'denied' end, decided_by = me, decided_at = now()
   where user_id = req_id;
  if approve then
    insert into public.admins (user_id, email, name, added_by) values (r.user_id, r.email, r.name, me)
    on conflict (user_id) do nothing;
  end if;
end $$;

-- Remove an editor (never yourself) and clear their request so they could ask again later.
create or replace function public.remove_editor(target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_editor() then raise exception 'Only editors can do this' using errcode = '42501'; end if;
  if target = auth.uid() then raise exception 'You cannot remove yourself' using errcode = '42501'; end if;
  delete from public.admins where user_id = target;
  delete from public.access_requests where user_id = target;
end $$;

revoke all on function public.resolve_access_request(uuid, boolean) from public, anon;
revoke all on function public.remove_editor(uuid) from public, anon;
grant execute on function public.resolve_access_request(uuid, boolean) to authenticated;
grant execute on function public.remove_editor(uuid) to authenticated;

-- ─── Storage: one public bucket called "media" ────────────────────────────────
-- Images are readable by everyone (they are embedded in public pages). Only editors can upload, replace or
-- delete, and only images up to 10 MB.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'])
on conflict (id) do update
  set public = true, file_size_limit = 10485760,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

drop policy if exists "media: public read" on storage.objects;
create policy "media: public read" on storage.objects for select using (bucket_id = 'media');
drop policy if exists "media: editors upload" on storage.objects;
create policy "media: editors upload" on storage.objects for insert with check (bucket_id = 'media' and public.is_editor());
drop policy if exists "media: editors replace" on storage.objects;
create policy "media: editors replace" on storage.objects for update
  using (bucket_id = 'media' and public.is_editor()) with check (bucket_id = 'media' and public.is_editor());
drop policy if exists "media: editors delete" on storage.objects;
create policy "media: editors delete" on storage.objects for delete using (bucket_id = 'media' and public.is_editor());

-- ─── The very first editor (run ONCE, after you have signed in to the site one time) ─────────────
-- Replace the email, then run just this statement:
--
--   insert into public.admins (user_id, email, name)
--   select id, email, 'Your name' from auth.users where email = 'you@example.com';
