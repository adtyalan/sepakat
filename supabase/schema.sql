-- Skema Database Sepakat (Supabase PostgreSQL)
-- Sesuai Langkah 3 dokumen Sepakat_Alur_Planning_dan_Tutorial.md

create table public.approval_requests (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  title text not null check (char_length(title) between 1 and 120),
  client_wallet text not null,
  file_name text not null,
  file_mime text not null,
  file_size integer not null check (file_size > 0 and file_size <= 3145728),
  storage_path text not null unique,
  file_sha256 text not null check (file_sha256 ~ '^[0-9a-f]{64}$'),
  review_token_hash text not null check (review_token_hash ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending' check (status in ('pending', 'approved')),
  approval_signature text unique,
  approval_slot bigint,
  chain_block_time timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint approval_fields_consistent check (
    (status = 'pending' and approval_signature is null
      and approval_slot is null and verified_at is null)
    or
    (status = 'approved' and approval_signature is not null
      and approval_slot is not null and verified_at is not null)
  )
);

alter table public.approval_requests enable row level security;
revoke all on table public.approval_requests from anon, authenticated;
grant all on table public.approval_requests to service_role;
