-- Estimate Editor 2.0 (2026-12-12, Shawn approved Phase 1)
-- valid_until: date the estimate's prices hold until (shown to the client)
-- version / version_history / sent_snapshot: updates keep the SAME client link.
--   Each time Monica sends (email or copy link) after changing lines, the
--   version goes up and a short "what changed" entry is saved.
alter table estimates add column if not exists valid_until date;
alter table estimates add column if not exists version integer not null default 1;
alter table estimates add column if not exists version_history jsonb not null default '[]'::jsonb;
alter table estimates add column if not exists sent_snapshot jsonb;
