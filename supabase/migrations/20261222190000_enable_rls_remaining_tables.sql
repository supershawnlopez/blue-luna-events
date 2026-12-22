-- Supabase security alert (Dec 22, 2026): 4 public tables had Row-Level
-- Security off, so anyone with the public (anon) key could read, edit or
-- delete them. Studio and the site reach these tables only through the
-- server's service-role key, which bypasses RLS, so turning it on with no
-- policies blocks the public key and changes nothing for the app.
-- Applied live by Claude on 2026-12-22 (Shawn approved); verified anon sees
-- 0 rows, service role sees all, anon delete affects nothing.
alter table public.catalog_items enable row level security;
alter table public.estimate_activity enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.stripe_webhook_events enable row level security;
