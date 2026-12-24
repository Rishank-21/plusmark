-- =====================================================================
-- Part 39: Switchable Razorpay Credentials (service_role ONLY)
--          Encrypted/isolated from anon & authenticated clients;
--          all reads/writes go strictly through TOTP-verified Edge Functions.
-- =====================================================================

create table if not exists public.payment_gateway_profiles (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'razorpay' check (provider = 'razorpay'),
  label text not null check (char_length(btrim(label)) between 1 and 80),
  mode text not null check (mode in ('test', 'live')),
  key_id text not null check (key_id ~ '^rzp_(test|live)_[A-Za-z0-9]+$'),
  key_secret text not null check (char_length(key_secret) >= 8),
  webhook_secret text,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

-- At most one active Razorpay profile at any instant
create unique index if not exists payment_gateway_profiles_single_active_idx
  on public.payment_gateway_profiles (provider)
  where is_active;

create trigger payment_gateway_profiles_updated
  before update on public.payment_gateway_profiles
  for each row execute function public.set_updated_at();

alter table public.payment_gateway_profiles enable row level security;

-- Lock down completely from public, anon, and authenticated roles.
-- Only Supabase Edge Functions using service_role can access this table.
revoke all on public.payment_gateway_profiles from public, anon, authenticated;
grant select, insert, update, delete on public.payment_gateway_profiles to service_role;

-- Audit log for credential changes (never stores plaintext secrets)
create table if not exists public.payment_credential_audit (
  id uuid primary key default gen_random_uuid(),
  action text not null check (action in ('create', 'update', 'activate', 'delete', 'test')),
  profile_id uuid,
  label text,
  key_id_masked text,
  mode text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.payment_credential_audit enable row level security;
revoke all on public.payment_credential_audit from public, anon, authenticated;
grant select on public.payment_credential_audit to authenticated;
grant insert, select on public.payment_credential_audit to service_role;

drop policy if exists payment_credential_audit_admin_read on public.payment_credential_audit;
create policy payment_credential_audit_admin_read on public.payment_credential_audit
  for select to authenticated
  using (public.is_admin());
