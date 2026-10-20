create or replace function public.update_unit_features(
  p_unit_id uuid,
  p_uses_tabs boolean,
  p_uses_tables boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not public.has_unit_permission(p_unit_id, 'settings:manage') then
    raise exception 'not authorized';
  end if;
  update public.unit_settings
  set uses_tabs = coalesce(p_uses_tabs, false),
      uses_tables = coalesce(p_uses_tables, false)
  where unit_id = p_unit_id;
  if not found then raise exception 'unit settings not found'; end if;
end;
$$;

revoke all on function public.update_unit_features(uuid, boolean, boolean) from public, anon;
grant execute on function public.update_unit_features(uuid, boolean, boolean) to authenticated;
