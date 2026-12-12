-- Grab & Go requests (Shawn approved 2026-12-12). A client builds an order on
-- /grab-and-go and sends a request; Monica confirms the time and turns it into
-- her normal estimate (deposit link). Prices are re-figured by the server.
create table if not exists grab_go_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_name text not null,
  client_phone text not null,
  client_email text not null,
  contact_pref text not null default 'text',      -- 'text' | 'call'
  items jsonb not null default '[]',               -- priced lines: label, detail, price, rental
  how text not null,                               -- 'pickup' | 'delivery'
  zip text,
  address text,
  delivery_miles numeric,
  delivery_area text,
  delivery_fee numeric,                            -- null = Monica quotes it
  subtotal numeric not null default 0,
  rental_deposit numeric not null default 0,
  total numeric not null default 0,
  event_date date not null,
  time_window text not null,
  confirmed_time text,
  note text,
  status text not null default 'new',              -- new | time_set | closed
  estimate_id uuid references estimates(id) on delete set null
);
create index if not exists grab_go_requests_created_idx on grab_go_requests (created_at desc);
alter table grab_go_requests enable row level security;

-- Small Studio-only settings (e.g. the pickup address Monica puts in her texts).
create table if not exists studio_settings (
  key text primary key,
  value text,
  updated_at timestamptz not null default now()
);
alter table studio_settings enable row level security;
