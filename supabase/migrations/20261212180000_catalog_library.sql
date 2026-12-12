-- Step 5 (2026-12-12): the Price List becomes a library that feeds the estimate sections.
-- section: which part of an estimate the item belongs to.
-- photo_url: picked from My Work.
-- options: sizes, each with its own price, e.g. [{"label":"6 ft","price":300}].
-- cost / vendor: private to Monica, never shown to clients.
-- show_on_website: saved now, used later by the Grab & Go shop.
alter table catalog_items add column if not exists section text not null default 'decor';
alter table catalog_items drop constraint if exists catalog_items_section_check;
alter table catalog_items add constraint catalog_items_section_check check (section in ('decor','sourced','planning','delivery'));
alter table catalog_items add column if not exists photo_url text;
alter table catalog_items add column if not exists options jsonb not null default '[]'::jsonb;
alter table catalog_items add column if not exists cost numeric;
alter table catalog_items add column if not exists vendor text;
alter table catalog_items add column if not exists show_on_website boolean not null default false;
