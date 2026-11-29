-- =====================================================================
-- Part 17: Admin AI Copilot settings & action audit log
-- Note: Protected strictly by public.is_admin() RLS so API keys and logs
-- are never readable by storefront visitors or non-admin users.
-- =====================================================================

create table if not exists public.admin_ai_settings (
  id text primary key default 'default' check (id = 'default'),
  provider text not null default 'auto' check (provider in ('auto', 'gemini', 'openai', 'anthropic')),
  model text,
  api_key text,
  auto_approve_destructive boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.admin_ai_settings enable row level security;
revoke all on public.admin_ai_settings from anon, authenticated;
grant select, insert, update, delete on public.admin_ai_settings to authenticated;

drop policy if exists admin_ai_settings_admin on public.admin_ai_settings;
create policy admin_ai_settings_admin on public.admin_ai_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create table if not exists public.admin_ai_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text,
  prompt text not null,
  tool_name text not null,
  tool_args jsonb not null default '{}'::jsonb,
  status text not null check (status in ('ok', 'blocked', 'error', 'pending_confirmation')),
  summary text,
  created_at timestamptz not null default now()
);

create index if not exists admin_ai_audit_logs_created_idx
  on public.admin_ai_audit_logs (created_at desc);

alter table public.admin_ai_audit_logs enable row level security;
revoke all on public.admin_ai_audit_logs from anon, authenticated;
grant select, insert on public.admin_ai_audit_logs to authenticated;

drop policy if exists admin_ai_audit_logs_admin on public.admin_ai_audit_logs;
create policy admin_ai_audit_logs_admin on public.admin_ai_audit_logs
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());
