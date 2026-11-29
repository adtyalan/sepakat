-- Skema Database Sepakat (Supabase PostgreSQL)
-- Jalankan sekali pada proyek baru. Untuk database v1 gunakan migrations/002_approve_pay.sql.
begin;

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

alter table public.approval_requests
  add column protocol_version smallint not null default 1,
  add column payment_network text,
  add column payment_asset text,
  add column recipient_wallet text,
  add column amount_lamports bigint,
  add column payment_status text not null default 'not_required',
  add constraint approval_payment_terms check (
    (protocol_version = 1 and payment_status = 'not_required'
      and payment_network is null and payment_asset is null
      and recipient_wallet is null and amount_lamports is null)
    or
    (protocol_version = 2 and payment_network is not distinct from 'devnet'
      and payment_asset is not distinct from 'SOL'
      and recipient_wallet is not null and recipient_wallet ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'
      and recipient_wallet <> client_wallet and amount_lamports is not null
      and amount_lamports between 1 and 9007199254740991
      and ((status = 'pending' and payment_status = 'pending')
        or (status = 'approved' and payment_status = 'paid')))
  );

create function public.guard_approval_terms() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.protocol_version = 2 and new.status <> 'pending' then
      raise exception 'New payment requests must start pending';
    end if;
  elsif row(new.id, new.owner_id, new.protocol_version, new.client_wallet,
            new.file_sha256, new.storage_path, new.file_mime, new.file_size, new.file_name,
            new.title, new.recipient_wallet, new.amount_lamports, new.payment_network, new.payment_asset)
    is distinct from row(old.id, old.owner_id, old.protocol_version, old.client_wallet,
            old.file_sha256, old.storage_path, old.file_mime, old.file_size, old.file_name,
            old.title, old.recipient_wallet, old.amount_lamports, old.payment_network, old.payment_asset)
    or (old.status = 'approved' and new is distinct from old) then
    raise exception 'Shared request terms and finalized proofs are immutable';
  end if;
  return new;
end;
$$;

create trigger guard_approval_terms before insert or update on public.approval_requests
  for each row execute function public.guard_approval_terms();

create table public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.approval_requests(id),
  status text not null default 'prepared'
    check (status in ('prepared','signed','expired','failed','settled')),
  blockhash text not null,
  unique (request_id, blockhash),
  first_slot bigint not null,
  last_valid_block_height bigint not null,
  fee_lamports bigint not null check (fee_lamports >= 0),
  message_hash text not null check (message_hash ~ '^[0-9a-f]{64}$'),
  signature text unique,
  signed_transaction text,
  created_at timestamptz not null default now(),
  check ((status = 'signed') = (signed_transaction is not null)),
  check (status <> 'prepared' or signature is null),
  check (status not in ('signed','settled','failed') or signature is not null)
);
create unique index one_active_payment on public.payment_attempts(request_id)
  where status in ('prepared','signed');
alter table public.payment_attempts enable row level security;
revoke all on public.payment_attempts from public, anon, authenticated;
grant all on public.payment_attempts to service_role;

-- Every caller locks the same invoice before choosing an attempt.
create function public.prepare_payment_attempt(p_request uuid, p_blockhash text,
  p_first_slot bigint, p_last_height bigint, p_fee bigint, p_digest text)
returns setof public.payment_attempts language plpgsql set search_path = '' as $$
begin
  perform id from public.approval_requests
    where id = p_request and protocol_version = 2 and status = 'pending' for update;
  if not found then return; end if;
  return query select * from public.payment_attempts
    where request_id = p_request and status in ('prepared','signed');
  if found then return; end if;
  return query insert into public.payment_attempts
    (request_id, blockhash, first_slot, last_valid_block_height, fee_lamports, message_hash)
    values (p_request, p_blockhash, p_first_slot, p_last_height, p_fee, p_digest)
    on conflict (request_id, blockhash) do nothing
    returning *;
end;
$$;

create function public.settle_payment_attempt(p_request uuid, p_attempt uuid,
  p_signature text, p_slot bigint, p_block_time timestamptz)
returns boolean language plpgsql set search_path = '' as $$
declare invoice public.approval_requests;
begin
  select * into invoice from public.approval_requests
    where id = p_request and protocol_version = 2 for update;
  if not found then return false; end if;
  if invoice.status = 'approved' then return invoice.approval_signature = p_signature; end if;

  update public.payment_attempts set status = 'settled', signed_transaction = null
    where id = p_attempt and request_id = p_request and signature = p_signature and status = 'signed';
  if not found then return false; end if;
  update public.approval_requests set status = 'approved', payment_status = 'paid',
    approval_signature = p_signature, approval_slot = p_slot, chain_block_time = p_block_time,
    verified_at = now() where id = p_request;
  return true;
end;
$$;

revoke all on function public.prepare_payment_attempt(uuid,text,bigint,bigint,bigint,text),
  public.settle_payment_attempt(uuid,uuid,text,bigint,timestamptz) from public, anon, authenticated;
grant execute on function public.prepare_payment_attempt(uuid,text,bigint,bigint,bigint,text),
  public.settle_payment_attempt(uuid,uuid,text,bigint,timestamptz) to service_role;
commit;
