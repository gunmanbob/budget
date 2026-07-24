-- ═══════════════════════════════════════════════════════════════════
--  Budget app — Supabase schema
--
--  Paste the whole file into Supabase → SQL Editor → Run.
--  Safe to run more than once; it will not duplicate or destroy data.
--
--  Read the SECURITY note at the bottom before wiring up any widget.
-- ═══════════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

-- ── one row per user ──────────────────────────────────────────────
create table if not exists public.budget_settings (
  user_id             uuid primary key references auth.users(id) on delete cascade,
  start_balance       numeric(12,2) not null default 0,
  tracking_start      date          not null default (date_trunc('month', now())::date),
  cycle_start         date          not null default current_date,
  approval_assumption numeric(4,3)  not null default 0.850
                                    check (approval_assumption between 0 and 1),
  per_donation        numeric(10,2) not null default 200,
  per_blood_test      numeric(10,2) not null default 300,
  updated_at          timestamptz   not null default now()
);

-- Added later: money that arrives on a schedule rather than by event, and the
-- rough grocery envelope. Both feed the waterfall on the Plan tab.
alter table public.budget_settings
  add column if not exists monthly_support    numeric(12,2) not null default 0,
  add column if not exists groceries_estimate numeric(12,2) not null default 0;

-- ── bonus ladder lives in data, not in code, so rates can change ──
create table if not exists public.bonus_tiers (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  min_approved integer       not null check (min_approved >= 0),
  bonus        numeric(10,2) not null check (bonus >= 0),
  unique (user_id, min_approved)
);

-- ── recurring monthly commitments ─────────────────────────────────
create table if not exists public.fixed_costs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  amount     numeric(12,2) not null default 0,
  due_day    smallint not null default 1 check (due_day between 1 and 31),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- The order needs get filled in the waterfall. Lower goes first; ties fall back
-- to due_day, so an untouched setup still fills in the order money leaves.
alter table public.fixed_costs
  add column if not exists priority smallint not null default 100;

-- ── one row per donation ──────────────────────────────────────────
create table if not exists public.donations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  donated_on date not null default current_date,
  amount     numeric(10,2) not null default 200,
  created_at timestamptz not null default now()
);

-- ── one row per blood test payout; closes a cycle ─────────────────
create table if not exists public.payouts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  paid_on         date not null default current_date,
  base            numeric(10,2) not null default 300,
  approved        integer not null default 0 check (approved >= 0),
  bonus           numeric(10,2) not null default 0,
  cycle_donations integer not null default 0 check (cycle_donations >= 0),
  created_at      timestamptz not null default now()
);

-- ── variable spending ─────────────────────────────────────────────
create table if not exists public.spending (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  spent_on   date not null default current_date,
  amount     numeric(12,2) not null,
  note       text,
  category   text,
  created_at timestamptz not null default now()
);

-- ── how whatever survives the needs gets divided ──────────────────
--  Percentages of the leftover, not fixed amounts, so the split holds
--  its shape whether the month was good or thin.
create table if not exists public.fun_splits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  percent    numeric(5,2) not null default 0 check (percent between 0 and 100),
  sort_order smallint not null default 100,
  created_at timestamptz not null default now()
);

-- ── indexes ───────────────────────────────────────────────────────
create index if not exists donations_user_date_idx on public.donations   (user_id, donated_on desc);
create index if not exists payouts_user_date_idx   on public.payouts     (user_id, paid_on desc);
create index if not exists spending_user_date_idx  on public.spending    (user_id, spent_on desc);
create index if not exists fixed_user_idx          on public.fixed_costs (user_id) where active;
create index if not exists fun_splits_user_idx     on public.fun_splits  (user_id, sort_order);

-- ── keep updated_at honest ────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $fn$
begin
  new.updated_at := now();
  return new;
end;
$fn$;

drop trigger if exists budget_settings_touch on public.budget_settings;
create trigger budget_settings_touch
  before update on public.budget_settings
  for each row execute function public.touch_updated_at();

-- ── row level security: you, and only you ─────────────────────────
do $rls$
declare t text;
begin
  foreach t in array array['budget_settings','bonus_tiers','fixed_costs',
                           'donations','payouts','spending','fun_splits']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format(
      'create policy own_rows on public.%I for all to authenticated '
      'using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$rls$;

-- ── first-run seed; call once after signing in ────────────────────
create or replace function public.seed_budget_defaults()
returns void
language plpgsql
security invoker
set search_path = public
as $seed$
declare uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'seed_budget_defaults must be called by a signed-in user';
  end if;

  insert into public.budget_settings (user_id)
  values (uid)
  on conflict (user_id) do nothing;

  insert into public.bonus_tiers (user_id, min_approved, bonus)
  values (uid, 12, 750), (uid, 18, 1400), (uid, 24, 2800), (uid, 30, 5500)
  on conflict (user_id, min_approved) do nothing;

  if not exists (select 1 from public.fixed_costs where user_id = uid) then
    insert into public.fixed_costs (user_id, name, amount, due_day)
    values (uid, 'Rent', 0, 1),
           (uid, 'Insurance', 0, 1),
           (uid, 'Bills', 0, 5),
           (uid, 'Subscriptions', 0, 15);
  end if;

  if not exists (select 1 from public.fun_splits where user_id = uid) then
    insert into public.fun_splits (user_id, name, percent, sort_order)
    values (uid, 'Savings', 40, 1),
           (uid, 'Eating out', 30, 2),
           (uid, 'Hobbies', 30, 3);
  end if;
end;
$seed$;

grant execute on function public.seed_budget_defaults() to authenticated;

-- ═══════════════════════════════════════════════════════════════════
--  SECURITY — please read
--
--  On TaskFlow we added read-only anon SELECT policies so the
--  Scriptable widget could see your tasks. Do NOT repeat that here.
--
--  The anon key ships inside every client and is effectively public.
--  On TaskFlow the worst case was a stranger reading task titles.
--  Here it would be your rent, your income and your balance.
--
--  This schema deliberately revokes anon entirely. If you later want
--  a home-screen widget, the right shape is a Postgres function with
--  security definer that returns only a single rounded number, called
--  with a dedicated token — not a table read. Ask me and I will
--  write it that way.
-- ═══════════════════════════════════════════════════════════════════
