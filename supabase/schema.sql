-- ============================================================================
-- AMoe-အမိုး — Complete Supabase PostgreSQL Schema (Fresh Install)
-- Run this entire script in your Supabase project's SQL Editor.
-- ============================================================================

-- Optional: Uncomment the lines below ONLY if you want to wipe existing tables
-- and rebuild the entire database from scratch.
-- drop table if exists public.notifications cascade;
-- drop table if exists public.family_history cascade;
-- drop table if exists public.finance_budgets cascade;
-- drop table if exists public.finance_entries cascade;
-- drop table if exists public.exchange_requests cascade;
-- drop table if exists public.smart_suggestions cascade;
-- drop table if exists public.household_tasks cascade;
-- drop table if exists public.forum_comments cascade;
-- drop table if exists public.forum_posts cascade;
-- drop table if exists public.direct_messages cascade;
-- drop table if exists public.family_members cascade;

create extension if not exists "pgcrypto";

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Family Members & Mother Accounts
create table if not exists public.family_members (
  id text primary key default ('member-' || replace(gen_random_uuid()::text, '-', '')),
  household_id text,
  auth_user_id text,
  login_id text,
  system_role text not null default 'member' check (system_role in ('admin', 'mother', 'member')),
  name text not null check (char_length(trim(name)) between 1 and 100),
  role_label text not null default 'Member' check (char_length(trim(role_label)) between 1 and 60),
  occupation_role text not null default 'other',
  available_slots jsonb not null default '[]'::jsonb,
  handle text not null check (char_length(trim(handle)) between 1 and 60),
  avatar_key text not null default 'thiri' check (avatar_key in ('thiri', 'maymay', 'koaung', 'maungmaung', 'hinn', 'anon')),
  availability text not null default 'available' check (availability in ('available', 'partially', 'busy', 'rest')),
  availability_label text not null default 'Available now',
  weekly_hours numeric(5, 2) not null default 0 check (weekly_hours >= 0),
  is_rest_day boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.family_members add column if not exists household_id text;
alter table public.family_members add column if not exists auth_user_id text;
alter table public.family_members add column if not exists login_id text;
alter table public.family_members add column if not exists system_role text not null default 'member';
alter table public.family_members add column if not exists role_label text not null default 'Member';
alter table public.family_members add column if not exists occupation_role text not null default 'other';
alter table public.family_members add column if not exists available_slots jsonb not null default '[]'::jsonb;

create index if not exists idx_family_members_household on public.family_members (household_id);
create index if not exists idx_family_members_system_role on public.family_members (system_role);
create unique index if not exists idx_family_members_login_id_unique
  on public.family_members (lower(login_id))
  where login_id is not null;

drop trigger if exists trg_family_members_updated_at on public.family_members;
create trigger trg_family_members_updated_at
before update on public.family_members
for each row execute function public.set_updated_at();

-- 2. Community Forum Posts (Mother & Admin)
create table if not exists public.forum_posts (
  id text primary key default ('post-' || replace(gen_random_uuid()::text, '-', '')),
  author_id text not null,
  author_name text not null check (char_length(trim(author_name)) between 1 and 100),
  author_handle text not null,
  avatar_key text not null default 'thiri',
  is_anonymous boolean not null default false,
  time_label text not null default 'ယခုလေးတင်',
  minutes_ago integer not null default 0 check (minutes_ago >= 0),
  category text not null check (category in ('cooking', 'parenting', 'household', 'finance', 'wellness', 'business')),
  category_label text not null,
  title text not null check (char_length(trim(title)) between 1 and 200),
  body text not null check (char_length(trim(body)) between 1 and 4000),
  image text,
  image_alt text,
  tags text[] not null default '{}',
  likes integer not null default 0 check (likes >= 0),
  liked_by_me boolean not null default false,
  saved_by_me boolean not null default false,
  liked_by jsonb not null default '[]'::jsonb,
  saved_by jsonb not null default '[]'::jsonb,
  poll jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.forum_posts add column if not exists liked_by jsonb not null default '[]'::jsonb;
alter table public.forum_posts add column if not exists saved_by jsonb not null default '[]'::jsonb;

create index if not exists idx_forum_posts_category on public.forum_posts (category);
create index if not exists idx_forum_posts_author on public.forum_posts (author_id);
create index if not exists idx_forum_posts_created_at on public.forum_posts (created_at desc);

drop trigger if exists trg_forum_posts_updated_at on public.forum_posts;
create trigger trg_forum_posts_updated_at
before update on public.forum_posts
for each row execute function public.set_updated_at();

-- 3. Community Forum Comments
create table if not exists public.forum_comments (
  id text primary key default ('comment-' || replace(gen_random_uuid()::text, '-', '')),
  post_id text not null references public.forum_posts(id) on delete cascade,
  author_id text not null,
  author_name text not null check (char_length(trim(author_name)) between 1 and 100),
  avatar_key text not null default 'thiri',
  time_label text not null default 'ယခုလေးတင်',
  text text not null check (char_length(trim(text)) between 1 and 1500),
  created_at timestamptz not null default now()
);

create index if not exists idx_forum_comments_post_id on public.forum_comments (post_id, created_at asc);

-- 4. Household Tasks
create table if not exists public.household_tasks (
  id text primary key default ('task-' || replace(gen_random_uuid()::text, '-', '')),
  household_id text,
  title text not null check (char_length(trim(title)) between 1 and 200),
  category text not null check (category in ('Cleaning', 'Cooking', 'Laundry', 'Shopping')),
  priority text not null default 'Medium' check (priority in ('High Priority', 'Medium', 'Low')),
  status text not null default 'pending' check (status in ('pending', 'in-progress', 'completed')),
  time_label text not null default 'ဒီနေ့',
  duration_minutes integer not null default 20 check (duration_minutes between 5 and 300),
  assignee_id text not null references public.family_members(id) on delete cascade,
  day_of_week text not null default 'Mon' check (day_of_week in ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun')),
  is_overdue boolean not null default false,
  completed_by_id text,
  completed_by_name text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.household_tasks add column if not exists household_id text;
alter table public.household_tasks add column if not exists completed_by_id text;
alter table public.household_tasks add column if not exists completed_by_name text;
alter table public.household_tasks add column if not exists completed_at timestamptz;

create index if not exists idx_household_tasks_status on public.household_tasks (status);
create index if not exists idx_household_tasks_assignee on public.household_tasks (assignee_id);
create index if not exists idx_household_tasks_household on public.household_tasks (household_id);

drop trigger if exists trg_household_tasks_updated_at on public.household_tasks;
create trigger trg_household_tasks_updated_at
before update on public.household_tasks
for each row execute function public.set_updated_at();

-- 5. Family Finance Entries (1-day summary, calendar date, note block, optional receipt image)
create table if not exists public.finance_entries (
  id text primary key default ('fin-' || replace(gen_random_uuid()::text, '-', '')),
  household_id text,
  title text not null check (char_length(trim(title)) between 1 and 200),
  category text not null check (category in ('Food', 'Utilities', 'Education', 'Savings', 'Household')),
  type text not null check (type in ('expense', 'income')),
  amount_mmk integer not null check (amount_mmk > 0),
  entry_date date not null default current_date,
  date_label text not null default 'ယနေ့',
  note text not null default '',
  image text,
  created_at timestamptz not null default now()
);

alter table public.finance_entries add column if not exists household_id text;
alter table public.finance_entries add column if not exists entry_date date not null default current_date;
alter table public.finance_entries add column if not exists note text not null default '';
alter table public.finance_entries add column if not exists image text;

create index if not exists idx_finance_entries_created_at on public.finance_entries (created_at desc);
create index if not exists idx_finance_entries_entry_date on public.finance_entries (entry_date desc);
create index if not exists idx_finance_entries_household_date on public.finance_entries (household_id, entry_date desc, created_at desc);

-- 6. Monthly Budget Plans & Priority Preferences per Family
create table if not exists public.finance_budgets (
  household_id text primary key,
  monthly_budget_mmk bigint not null default 0 check (monthly_budget_mmk >= 0),
  priorities jsonb not null default '{"Food":"high","Utilities":"high","Education":"high","Household":"medium","Savings":"medium"}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.finance_budgets add column if not exists monthly_budget_mmk bigint not null default 0;
alter table public.finance_budgets alter column monthly_budget_mmk type bigint;
alter table public.finance_budgets add column if not exists priorities jsonb not null default '{"Food":"high","Utilities":"high","Education":"high","Household":"medium","Savings":"medium"}'::jsonb;
alter table public.finance_budgets add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_finance_budgets_updated_at on public.finance_budgets;
create trigger trg_finance_budgets_updated_at
before update on public.finance_budgets
for each row execute function public.set_updated_at();

-- 7. Family Activity History ("Who did what in their family")
create table if not exists public.family_history (
  id text primary key default ('hist-' || replace(gen_random_uuid()::text, '-', '')),
  household_id text,
  actor_id text not null,
  actor_name text not null check (char_length(trim(actor_name)) between 1 and 100),
  action_type text not null check (
    action_type in (
      'task_created',
      'task_started',
      'task_completed',
      'task_reopened',
      'task_deleted',
      'swap_requested',
      'swap_approved',
      'availability_updated',
      'member_added'
    )
  ),
  summary text not null check (char_length(trim(summary)) between 1 and 500),
  target_title text,
  created_at timestamptz not null default now()
);

create index if not exists idx_family_history_household_created on public.family_history (household_id, created_at desc);

-- 8. Notifications / Alerts
create table if not exists public.notifications (
  id text primary key default ('notif-' || replace(gen_random_uuid()::text, '-', '')),
  household_id text,
  title text not null check (char_length(trim(title)) between 1 and 200),
  body text not null check (char_length(trim(body)) between 1 and 1000),
  time_label text not null default 'ယခုလေးတင်',
  read boolean not null default false,
  target_view text not null default 'household' check (
    target_view in ('landing', 'community', 'household', 'history', 'finance', 'alerts', 'profile')
  ),
  created_at timestamptz not null default now()
);

alter table public.notifications add column if not exists household_id text;
update public.notifications set target_view = 'household' where target_view = 'smart';
alter table public.notifications drop constraint if exists notifications_target_view_check;
alter table public.notifications
  add constraint notifications_target_view_check
  check (target_view in ('landing', 'community', 'household', 'history', 'finance', 'alerts', 'profile'));

create index if not exists idx_notifications_household_created on public.notifications (household_id, created_at desc);

-- ============================================================================
-- Row Level Security (RLS)
-- Backend API routes enforce auth + household isolation using SUPABASE_SERVICE_ROLE_KEY.
-- ============================================================================
alter table public.family_members enable row level security;
alter table public.forum_posts enable row level security;
alter table public.forum_comments enable row level security;
alter table public.household_tasks enable row level security;
alter table public.finance_entries enable row level security;
alter table public.finance_budgets enable row level security;
alter table public.family_history enable row level security;
alter table public.notifications enable row level security;
