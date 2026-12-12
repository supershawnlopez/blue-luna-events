-- Grab & Go: when the client agreed to the rental terms (null = no rentals in the order).
alter table public.grab_go_requests add column if not exists rental_terms_agreed_at timestamptz;
