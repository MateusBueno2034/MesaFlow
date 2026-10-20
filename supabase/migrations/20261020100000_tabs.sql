-- Comandas: agrupam vários pedidos e permitem pagamentos parciais sem perder
-- o histórico individual de cada pedido.

create type public.tab_status as enum ('open', 'closed', 'cancelled');

create or replace function public.validate_order_unit_settings()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.channel = 'table' and not exists (
    select 1 from public.unit_settings where unit_id = new.unit_id and uses_tables
  ) then
    raise exception 'tables are disabled for this unit';
  end if;
  return new;
end;
$$;

create table public.tabs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  tab_number bigint not null check (tab_number > 0),
  code text not null check (char_length(btrim(code)) between 1 and 40),
  customer_name text check (customer_name is null or char_length(customer_name) <= 160),
  table_number integer check (table_number is null or table_number > 0),
  status public.tab_status not null default 'open',
  opened_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  opened_at timestamptz not null default now(),
  closed_by uuid references auth.users(id) on delete restrict,
  closed_at timestamptz,
  foreign key (unit_id, company_id) references public.units(id, company_id),
  check ((status = 'open' and closed_at is null and closed_by is null)
      or (status <> 'open' and closed_at is not null and closed_by is not null))
);

create unique index tabs_open_number on public.tabs(unit_id, tab_number) where status = 'open';
create unique index tabs_open_code on public.tabs(unit_id, lower(code)) where status = 'open';
create unique index tabs_open_table on public.tabs(unit_id, table_number) where status = 'open' and table_number is not null;

create table public.tab_orders (
  tab_id uuid not null references public.tabs(id) on delete restrict,
  order_id uuid primary key references public.orders(id) on delete restrict,
  added_at timestamptz not null default now(),
  added_by uuid not null default auth.uid() references auth.users(id) on delete restrict
);

create trigger orders_unit_settings_check
before insert on public.orders
for each row execute function public.validate_order_unit_settings();

create table public.tab_sequences (
  unit_id uuid primary key references public.units(id) on delete cascade,
  next_number bigint not null default 1 check (next_number > 0)
);

create or replace function public.open_tab(
  p_unit_id uuid,
  p_code text default null,
  p_customer_name text default null,
  p_table_number integer default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_company_id uuid;
  v_tab_id uuid;
  v_number bigint;
  v_code text := nullif(btrim(coalesce(p_code, '')), '');
  v_uses_tabs boolean;
  v_uses_tables boolean;
begin
  if auth.uid() is null or not public.has_unit_permission(p_unit_id, 'orders:create') then
    raise exception 'not authorized';
  end if;
  select u.company_id, coalesce(s.uses_tabs, false), coalesce(s.uses_tables, false)
    into v_company_id, v_uses_tabs, v_uses_tables
    from public.units u left join public.unit_settings s on s.unit_id = u.id
    where u.id = p_unit_id;
  if v_company_id is null then raise exception 'unit not found'; end if;
  if not v_uses_tabs then raise exception 'tabs are disabled for this unit'; end if;
  if p_table_number is not null and not v_uses_tables then raise exception 'tables are disabled for this unit'; end if;
  if p_table_number is not null and p_table_number <= 0 then raise exception 'invalid table number'; end if;
  if p_customer_name is not null and char_length(p_customer_name) > 160 then raise exception 'invalid customer name'; end if;
  insert into public.tab_sequences(unit_id) values (p_unit_id) on conflict do nothing;
  select next_number into v_number from public.tab_sequences where unit_id = p_unit_id for update;
  update public.tab_sequences set next_number = next_number + 1 where unit_id = p_unit_id;
  if v_code is null then v_code := 'C-' || v_number::text; end if;
  insert into public.tabs(company_id, unit_id, tab_number, code, customer_name, table_number)
  values (v_company_id, p_unit_id, v_number, v_code, nullif(btrim(p_customer_name), ''), p_table_number)
  returning id into v_tab_id;
  return v_tab_id;
exception when unique_violation then
  raise exception 'an open tab with this code already exists';
end;
$$;


create or replace function public.attach_order_to_tab(p_tab_id uuid, p_order_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tab public.tabs%rowtype;
  v_order public.orders%rowtype;
begin
  select * into v_tab from public.tabs where id = p_tab_id for update;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found or v_tab.status <> 'open' or v_order.id is null
    or v_tab.unit_id <> v_order.unit_id
    or not public.has_unit_permission(v_tab.unit_id, 'orders:create') then
    raise exception 'tab or order is invalid';
  end if;
  if exists (select 1 from public.tab_orders where order_id = p_order_id) then
    raise exception 'order is already attached to a tab';
  end if;
  insert into public.tab_orders(tab_id, order_id) values (p_tab_id, p_order_id);
end;
$$;

create or replace function public.record_tab_payment(
  p_tab_id uuid,
  p_method public.payment_method,
  p_amount_cents bigint,
  p_received_cents bigint default 0
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tab public.tabs%rowtype;
  v_order public.orders%rowtype;
  v_remaining bigint := p_amount_cents;
  v_paid bigint;
  v_balance bigint;
  v_allocated bigint;
  v_cash_received bigint := 0;
  v_payment_id uuid;
begin
  select * into v_tab from public.tabs where id = p_tab_id for update;
  if not found or v_tab.status <> 'open' or not public.has_unit_permission(v_tab.unit_id, 'payments:record') then
    raise exception 'tab is not available for payment';
  end if;
  if p_amount_cents <= 0 then raise exception 'payment amount must be positive'; end if;
  if p_method = 'cash' and p_received_cents < p_amount_cents then raise exception 'cash received is insufficient'; end if;
  for v_order in
    select o.* from public.orders o join public.tab_orders t on t.order_id = o.id
    where t.tab_id = p_tab_id and o.status <> 'cancelled' order by o.created_at, o.id for update
  loop
    select coalesce(sum(amount_cents), 0) into v_paid from public.payments where order_id = v_order.id;
    v_balance := v_order.total_cents - v_paid;
    if v_balance > 0 and v_remaining > 0 then
      v_allocated := least(v_remaining, v_balance);
      if p_method = 'cash' then
        v_cash_received := case when v_remaining = v_allocated then p_received_cents - (p_amount_cents - v_remaining) else v_allocated end;
      end if;
      v_payment_id := public.record_payment(v_order.id, p_method, v_allocated,
        case when p_method = 'cash' then v_cash_received else 0 end);
      v_remaining := v_remaining - v_allocated;
    end if;
  end loop;
  if v_remaining > 0 then raise exception 'payment exceeds tab balance'; end if;
  return v_payment_id;
end;
$$;

create or replace function public.close_tab(p_tab_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tab public.tabs%rowtype;
  v_unpaid bigint;
begin
  select * into v_tab from public.tabs where id = p_tab_id for update;
  if not found or v_tab.status <> 'open' or not public.has_unit_permission(v_tab.unit_id, 'payments:record') then
    raise exception 'tab is not available for closing';
  end if;
  select coalesce(sum(o.total_cents - coalesce(p.paid, 0)), 0) into v_unpaid
  from public.tab_orders t join public.orders o on o.id = t.order_id
  left join (select order_id, sum(amount_cents) paid from public.payments group by order_id) p on p.order_id = o.id
  where t.tab_id = p_tab_id and o.status <> 'cancelled';
  if v_unpaid > 0 then raise exception 'tab still has an outstanding balance'; end if;
  update public.tabs set status = 'closed', closed_by = auth.uid(), closed_at = now() where id = p_tab_id;
end;
$$;

alter table public.tabs enable row level security;
alter table public.tabs force row level security;
alter table public.tab_orders enable row level security;
alter table public.tab_orders force row level security;
alter table public.tab_sequences enable row level security;
alter table public.tab_sequences force row level security;

create policy tabs_read on public.tabs for select to authenticated using (public.has_unit_permission(unit_id, 'orders:view'));
create policy tab_orders_read on public.tab_orders for select to authenticated using (
  exists (select 1 from public.tabs t where t.id = tab_id and public.has_unit_permission(t.unit_id, 'orders:view'))
);
create policy tab_sequences_read on public.tab_sequences for select to authenticated using (public.has_unit_access(unit_id));

revoke all on public.tabs, public.tab_orders, public.tab_sequences from anon, authenticated;
grant select on public.tabs, public.tab_orders, public.tab_sequences to authenticated;
grant execute on function public.open_tab(uuid, text, text, integer) to authenticated;
grant execute on function public.attach_order_to_tab(uuid, uuid) to authenticated;
grant execute on function public.record_tab_payment(uuid, public.payment_method, bigint, bigint) to authenticated;
grant execute on function public.close_tab(uuid) to authenticated;
revoke execute on function public.validate_order_unit_settings() from public, anon, authenticated;
