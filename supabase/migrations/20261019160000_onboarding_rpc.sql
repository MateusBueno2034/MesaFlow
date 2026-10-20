-- Creates the first company atomically for the currently authenticated user.
-- The caller never supplies a user id or a membership role.

create or replace function public.create_initial_workspace(
  p_company_name text,
  p_unit_name text,
  p_unit_address text default '',
  p_products jsonb default '[]'::jsonb
)
returns table (company_id uuid, unit_id uuid)
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_company_id uuid;
  v_unit_id uuid;
  v_member_id uuid;
  item record;
  v_name text;
  v_price bigint;
  v_sku text;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if char_length(btrim(p_company_name)) not between 2 and 120 then
    raise exception 'invalid company name';
  end if;
  if char_length(btrim(p_unit_name)) not between 2 and 120 then
    raise exception 'invalid unit name';
  end if;
  if p_unit_address is null or char_length(p_unit_address) > 240 then
    raise exception 'invalid unit address';
  end if;
  if jsonb_typeof(p_products) <> 'array' or jsonb_array_length(p_products) > 100 then
    raise exception 'invalid products';
  end if;

  insert into public.companies (name, created_by)
  values (btrim(p_company_name), auth.uid())
  returning id into v_company_id;

  insert into public.units (company_id, name, address)
  values (v_company_id, btrim(p_unit_name), btrim(p_unit_address))
  returning id into v_unit_id;

  insert into public.company_members (company_id, user_id, role, status, title)
  values (v_company_id, auth.uid(), 'owner', 'active', 'Responsável pela empresa')
  returning id into v_member_id;

  insert into public.member_units (member_id, unit_id)
  values (v_member_id, v_unit_id);

  insert into public.unit_settings (unit_id)
  values (v_unit_id);

  for item in
    select *
    from jsonb_to_recordset(p_products) as x(name text, price_cents bigint, category_name text, description text)
  loop
    v_name := btrim(item.name);
    v_price := item.price_cents;
    if v_name is null or char_length(v_name) not between 2 and 160 or v_price is null or v_price <= 0 then
      raise exception 'invalid product';
    end if;
    if item.description is not null and char_length(item.description) > 500 then
      raise exception 'invalid product description';
    end if;
    if item.category_name is not null and char_length(btrim(item.category_name)) > 80 then
      raise exception 'invalid category name';
    end if;

    if nullif(btrim(item.category_name), '') is not null then
      if not exists (
        select 1
        from public.categories existing_category
        where existing_category.company_id = v_company_id
          and existing_category.name = btrim(item.category_name)
      ) then
        insert into public.categories (company_id, name)
        values (v_company_id, btrim(item.category_name));
      end if;
    end if;

    v_sku := 'PRD-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    insert into public.products (company_id, category_id, name, sku, description, price_cents)
    values (
      v_company_id,
      (select c.id from public.categories c where c.company_id = v_company_id and c.name = nullif(btrim(item.category_name), '')),
      v_name,
      v_sku,
      coalesce(item.description, ''),
      v_price
    );
  end loop;

  return query select v_company_id, v_unit_id;
end;
$$;

revoke all on function public.create_initial_workspace(text, text, text, jsonb) from public, anon;
grant execute on function public.create_initial_workspace(text, text, text, jsonb) to authenticated;
