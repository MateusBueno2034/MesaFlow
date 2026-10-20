create type public.member_invitation_status as enum ('pending', 'accepted', 'cancelled', 'expired');

create table public.member_invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  invited_email text not null check (char_length(btrim(invited_email)) between 3 and 320),
  role public.member_role not null check (role <> 'owner'),
  unit_ids uuid[] not null check (cardinality(unit_ids) > 0),
  token_hash text not null unique,
  status public.member_invitation_status not null default 'pending',
  expires_at timestamptz not null,
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  accepted_by uuid references auth.users(id) on delete restrict,
  accepted_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'pending' and accepted_at is null and cancelled_at is null)
      or (status = 'accepted' and accepted_at is not null and accepted_by is not null)
      or (status = 'cancelled' and cancelled_at is not null)
      or status = 'expired')
);

create index member_invitations_company_idx on public.member_invitations(company_id, status, created_at desc);
create unique index member_invitations_pending_email_idx
  on public.member_invitations(company_id, lower(invited_email))
  where status = 'pending';

revoke all on public.member_invitations from anon, authenticated;
grant select on public.member_invitations to authenticated;
alter table public.member_invitations enable row level security;
alter table public.member_invitations force row level security;

create policy member_invitations_read on public.member_invitations
for select to authenticated
using (public.has_company_permission(company_id, 'team:manage'));

create or replace function public.create_member_invitation(
  p_email text,
  p_role public.member_role,
  p_unit_ids uuid[],
  p_expires_in_hours integer default 72
)
returns table(invitation_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_company_id uuid;
  v_token text;
  v_id uuid;
  v_expires timestamptz;
begin
  if p_role = 'owner' or p_expires_in_hours not between 1 and 168
     or char_length(btrim(coalesce(p_email, ''))) < 3
     or cardinality(coalesce(p_unit_ids, '{}'::uuid[])) = 0 then
    raise exception 'invalid invitation';
  end if;
  select company_id into v_company_id
  from public.company_members
  where user_id = auth.uid() and status = 'active' and role = 'owner'
  limit 1;
  if v_company_id is null then raise exception 'not authorized'; end if;
  if exists (
    select 1 from public.company_members
    where company_id = v_company_id and lower((select email from auth.users where id = user_id)) = lower(btrim(p_email)) and status = 'active'
  ) then raise exception 'user is already a member'; end if;
  if exists (
    select 1 from public.member_invitations
    where company_id = v_company_id and lower(invited_email) = lower(btrim(p_email)) and status = 'pending'
  ) then raise exception 'invitation already exists'; end if;
  if exists (
    select 1 from unnest(p_unit_ids) unit_id
    where not exists (select 1 from public.units where id = unit_id and company_id = v_company_id)
  ) then raise exception 'unit is not part of the company'; end if;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires := now() + make_interval(hours => p_expires_in_hours);
  insert into public.member_invitations(company_id, invited_email, role, unit_ids, token_hash, expires_at)
  values (v_company_id, lower(btrim(p_email)), p_role, p_unit_ids, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_expires)
  returning id into v_id;
  return query select v_id, v_token, v_expires;
end;
$$;

create or replace function public.accept_member_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_invite public.member_invitations%rowtype;
  v_member_id uuid;
  v_email text;
begin
  if auth.uid() is null or char_length(coalesce(p_token, '')) <> 64 then raise exception 'invalid invitation'; end if;
  select email into v_email from auth.users where id = auth.uid();
  select * into v_invite from public.member_invitations
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
  for update;
  if not found then raise exception 'invitation not found'; end if;
  if v_invite.status <> 'pending' then raise exception 'invitation is no longer available'; end if;
  if v_invite.expires_at <= now() then
    update public.member_invitations set status = 'expired' where id = v_invite.id;
    raise exception 'invitation expired';
  end if;
  if lower(coalesce(v_email, '')) <> lower(v_invite.invited_email) then raise exception 'invitation email does not match'; end if;
  if exists (select 1 from public.company_members where company_id = v_invite.company_id and user_id = auth.uid() and status = 'active') then
    raise exception 'user is already a member';
  end if;
  insert into public.company_members(company_id, user_id, role, status, title)
  values (v_invite.company_id, auth.uid(), v_invite.role, 'active', '')
  returning id into v_member_id;
  insert into public.member_units(member_id, unit_id)
  select v_member_id, unit_id from unnest(v_invite.unit_ids) unit_id;
  update public.member_invitations
  set status = 'accepted', accepted_by = auth.uid(), accepted_at = now()
  where id = v_invite.id;
  return v_member_id;
end;
$$;

create or replace function public.cancel_member_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not exists (
    select 1 from public.member_invitations i
    where i.id = p_invitation_id
      and i.status = 'pending'
      and public.has_company_permission(i.company_id, 'team:manage')
  ) then raise exception 'invitation not found or not authorized'; end if;
  update public.member_invitations set status = 'cancelled', cancelled_at = now() where id = p_invitation_id;
end;
$$;

revoke all on function public.create_member_invitation(text, public.member_role, uuid[], integer) from public, anon;
revoke all on function public.accept_member_invitation(text) from public, anon;
revoke all on function public.cancel_member_invitation(uuid) from public, anon;
grant execute on function public.create_member_invitation(text, public.member_role, uuid[], integer) to authenticated;
grant execute on function public.accept_member_invitation(text) to authenticated;
grant execute on function public.cancel_member_invitation(uuid) to authenticated;
