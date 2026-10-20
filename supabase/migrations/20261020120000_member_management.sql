create or replace function public.manage_company_member(
  p_member_id uuid,
  p_role public.member_role,
  p_status public.member_status,
  p_title text default ''
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_target public.company_members%rowtype;
  v_actor_role public.member_role;
  v_active_owners bigint;
begin
  select * into v_target from public.company_members where id = p_member_id for update;
  if not found then raise exception 'member not found'; end if;
  select role into v_actor_role
  from public.company_members
  where company_id = v_target.company_id and user_id = auth.uid() and status = 'active'
  for update;
  if v_actor_role is null or v_actor_role <> 'owner' then raise exception 'not authorized'; end if;
  if char_length(coalesce(p_title, '')) > 120 then raise exception 'title is too long'; end if;
  if v_target.user_id = auth.uid() and (p_role <> 'owner' or p_status <> 'active') then
    raise exception 'owner cannot remove own access';
  end if;
  if v_target.role = 'owner' and (p_role <> 'owner' or p_status <> 'active') then
    select count(*) into v_active_owners
    from public.company_members
    where company_id = v_target.company_id and role = 'owner' and status = 'active';
    if v_active_owners <= 1 then raise exception 'the last owner cannot be changed'; end if;
  end if;
  update public.company_members
  set role = p_role, status = p_status, title = btrim(coalesce(p_title, ''))
  where id = v_target.id;
end;
$$;

revoke all on function public.manage_company_member(uuid, public.member_role, public.member_status, text) from public, anon;
grant execute on function public.manage_company_member(uuid, public.member_role, public.member_status, text) to authenticated;
