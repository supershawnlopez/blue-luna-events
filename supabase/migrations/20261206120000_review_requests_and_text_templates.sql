-- Review asks by text (Shawn + team, 2026-12-06). Monica sends from her own
-- phone; we only remember who was asked, who opened the link, who reviewed.
create table if not exists public.client_flags (
  client_key text primary key,          -- client's email (lowercase), or "contact:<id>" for hand-added people
  display_name text,
  review_slug text unique,               -- bluelunaevents.com/review/<slug>
  review_asked_at timestamptz,
  review_opened_at timestamptz,
  review_open_count int not null default 0,
  reviewed_at timestamptz,               -- Monica taps "Reviewed ⭐"
  created_at timestamptz not null default now()
);
alter table public.client_flags enable row level security; -- server (service role) only

-- Text templates live with the email templates so Monica edits both in one place.
alter table public.email_templates
  add column if not exists channel text not null default 'email' check (channel in ('email', 'text'));
