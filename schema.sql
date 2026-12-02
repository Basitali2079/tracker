-- Paste this whole file into Supabase > SQL Editor > Run

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  company text,
  country text,
  cost numeric not null,
  currency text not null default 'EUR',
  tax_rate numeric not null default 0,
  commission_pct numeric not null default 2,
  fx_rate numeric,
  start_date date,
  end_date date,
  tax_changes jsonb not null default '[]'::jsonb,
  calc_mode text not null default 'daily',
  created_at timestamptz not null default now()
);

create table if not exists tax_rates (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  country text not null,
  rate numeric not null,
  primary key (user_id, country)
);

alter table projects enable row level security;
alter table tax_rates enable row level security;

create policy "own projects" on projects
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own tax rates" on tax_rates
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Only needed if you already ran an older version of this file:
alter table projects add column if not exists end_date date;
alter table projects add column if not exists tax_changes jsonb not null default '[]'::jsonb;
alter table projects add column if not exists calc_mode text not null default 'daily';
