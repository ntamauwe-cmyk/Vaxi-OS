-- Run once in the Supabase SQL Editor for the dedicated Infinite Rem project.
create table if not exists public.workspaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb
);

alter table public.workspaces enable row level security;

revoke all on table public.workspaces from anon;
grant select, insert, update, delete on table public.workspaces to authenticated;

create policy "Workspace owners can read their own data"
  on public.workspaces for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Workspace owners can create their own data"
  on public.workspaces for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Workspace owners can update their own data"
  on public.workspaces for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Workspace owners can delete their own data"
  on public.workspaces for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Operational check-in records are separate from the plan document so they can
-- be scheduled and audited without granting the browser any ability to trigger
-- successor contact. All dates are UTC. Contact details remain in the owner's
-- private workspace; this table stores only the lifecycle state.
create table if not exists public.checkin_schedules (
  user_id uuid primary key references auth.users (id) on delete cascade,
  interval_months smallint not null check (interval_months in (1, 3, 6)),
  grace_days smallint not null check (grace_days in (14, 30, 60)),
  next_checkin_at timestamptz not null,
  last_confirmed_at timestamptz,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.checkin_schedules enable row level security;
revoke all on table public.checkin_schedules from anon;
grant select, insert, update, delete on table public.checkin_schedules to authenticated;

create policy "Owners can read their check-in schedule"
  on public.checkin_schedules for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Owners can create their check-in schedule"
  on public.checkin_schedules for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Owners can update their check-in schedule"
  on public.checkin_schedules for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Owners can delete their check-in schedule"
  on public.checkin_schedules for delete to authenticated
  using ((select auth.uid()) = user_id);

-- This queue is service-only. A scheduled backend must create the first
-- reminder when due, send reminders with idempotency keys, and start escalation
-- only after a due date plus grace period and the configured owner-approved
-- evidence steps. It must never publish a plan or issue credentials by itself.
create table if not exists public.checkin_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  event_type text not null check (event_type in (
    'reminder_due', 'reminder_sent', 'owner_confirmed',
    'grace_period_started', 'escalation_review_required', 'cancelled'
  )),
  occurred_at timestamptz not null default now(),
  idempotency_key text not null unique,
  metadata jsonb not null default '{}'::jsonb
);

alter table public.checkin_events enable row level security;
revoke all on table public.checkin_events from anon, authenticated;
grant all on table public.checkin_events to service_role;
create index if not exists checkin_schedules_due_idx
  on public.checkin_schedules (next_checkin_at)
  where enabled;
create index if not exists checkin_events_user_time_idx
  on public.checkin_events (user_id, occurred_at desc);
