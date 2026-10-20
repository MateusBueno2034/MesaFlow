-- MesaFlow MVP schema.
-- This migration contains no demo data. Run seed data separately.

create extension if not exists pgcrypto;

create type public.member_role as enum ('owner', 'manager', 'attendant');
create type public.member_status as enum ('active', 'invited', 'suspended');
create type public.order_channel as enum ('counter', 'pickup', 'table');
create type public.order_status as enum ('new', 'preparing', 'ready', 'delivered', 'cancelled');
create type public.payment_method as enum ('pix', 'credit', 'debit', 'cash');
create type public.payment_status as enum ('pending', 'partial', 'paid', 'refunded');
create type public.cash_movement_type as enum ('opening', 'sale', 'withdrawal', 'supply', 'closing', 'adjustment');
create type public.inventory_movement_type as enum ('purchase', 'sale', 'adjustment', 'loss', 'return');

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  address text not null default '' check (char_length(address) <= 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name),
  unique (id, company_id)
);

create table public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  role public.member_role not null default 'attendant',
  status public.member_status not null default 'active',
  title text not null default '' check (char_length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, user_id)
);

create table public.member_units (
  member_id uuid not null references public.company_members(id) on delete cascade,
  unit_id uuid not null references public.units(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (member_id, unit_id)
);

create table public.member_permissions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references public.company_members(id) on delete cascade,
  unit_id uuid references public.units(id) on delete restrict,
  permission text not null check (permission in (
    'orders:view', 'orders:create', 'orders:update', 'orders:cancel',
    'products:view', 'products:edit', 'settings:manage', 'inventory:manage',
    'cash:manage', 'payments:record', 'team:manage'
  )),
  granted boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index member_permissions_unique
  on public.member_permissions (member_id, coalesce(unit_id, '00000000-0000-0000-0000-000000000000'::uuid), permission);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name),
  unique (id, company_id)
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  category_id uuid references public.categories(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 160),
  sku text not null check (char_length(btrim(sku)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  price_cents bigint not null check (price_cents > 0),
  prep_time_minutes integer check (prep_time_minutes is null or prep_time_minutes > 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, sku),
  foreign key (category_id, company_id) references public.categories(id, company_id)
);

create table public.product_price_history (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete restrict,
  price_cents bigint not null check (price_cents > 0),
  valid_from timestamptz not null default now(),
  recorded_by uuid default auth.uid() references auth.users(id) on delete restrict
);

create table public.unit_settings (
  unit_id uuid primary key references public.units(id) on delete cascade,
  uses_tables boolean not null default false,
  uses_tabs boolean not null default false,
  prepares_orders boolean not null default true,
  service_fee_percent numeric(5,2) not null default 0 check (service_fee_percent between 0 and 100),
  currency_code text not null default 'BRL' check (currency_code = 'BRL'),
  updated_at timestamptz not null default now()
);

create table public.unit_order_sequences (
  unit_id uuid primary key references public.units(id) on delete cascade,
  next_number bigint not null default 1 check (next_number > 0)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  order_number bigint not null check (order_number > 0),
  channel public.order_channel not null,
  table_number integer check (table_number is null or table_number > 0),
  customer_name text check (customer_name is null or char_length(customer_name) <= 160),
  subtotal_cents bigint not null check (subtotal_cents >= 0),
  service_fee_cents bigint not null default 0 check (service_fee_cents >= 0),
  total_cents bigint not null check (total_cents = subtotal_cents + service_fee_cents),
  payment_status public.payment_status not null default 'pending',
  status public.order_status not null default 'new',
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (unit_id, order_number),
  foreign key (unit_id, company_id) references public.units(id, company_id)
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  product_name_snapshot text not null,
  unit_price_cents_snapshot bigint not null check (unit_price_cents_snapshot > 0),
  quantity integer not null check (quantity > 0),
  line_total_cents bigint generated always as (unit_price_cents_snapshot * quantity) stored,
  created_at timestamptz not null default now()
);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  from_status public.order_status,
  to_status public.order_status not null,
  reason text,
  changed_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  changed_at timestamptz not null default now()
);

create table public.order_cancellations (
  order_id uuid primary key references public.orders(id) on delete restrict,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  cancelled_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  cancelled_at timestamptz not null default now()
);

create table public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  opened_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  opened_at timestamptz not null default now(),
  opening_amount_cents bigint not null default 0 check (opening_amount_cents >= 0),
  closed_by uuid references auth.users(id) on delete restrict,
  closed_at timestamptz,
  closing_amount_cents bigint check (closing_amount_cents is null or closing_amount_cents >= 0),
  foreign key (unit_id, company_id) references public.units(id, company_id),
  check ((closed_at is null and closed_by is null and closing_amount_cents is null)
      or (closed_at is not null and closed_by is not null and closing_amount_cents is not null))
);

create unique index one_open_cash_session_per_unit on public.cash_sessions(unit_id) where closed_at is null;

create table public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  cash_session_id uuid not null references public.cash_sessions(id) on delete restrict,
  company_id uuid not null references public.companies(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  movement_type public.cash_movement_type not null,
  amount_cents bigint not null check (amount_cents <> 0),
  description text not null default '' check (char_length(description) <= 500),
  order_id uuid references public.orders(id) on delete restrict,
  recorded_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  foreign key (unit_id, company_id) references public.units(id, company_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  company_id uuid not null references public.companies(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  method public.payment_method not null,
  amount_cents bigint not null check (amount_cents > 0),
  received_cents bigint not null default 0 check (received_cents >= 0),
  change_cents bigint not null default 0 check (change_cents >= 0),
  cash_session_id uuid references public.cash_sessions(id) on delete restrict,
  recorded_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (method <> 'cash' or received_cents >= amount_cents),
  check (method <> 'cash' or change_cents = received_cents - amount_cents),
  check (method = 'cash' or (received_cents = 0 and change_cents = 0)),
  check ((method = 'cash' and cash_session_id is not null) or (method <> 'cash' and cash_session_id is null)),
  foreign key (unit_id, company_id) references public.units(id, company_id)
);

create table public.inventory_stock (
  unit_id uuid not null references public.units(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  quantity numeric(14,3) not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (unit_id, product_id)
);

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  movement_type public.inventory_movement_type not null,
  quantity_delta numeric(14,3) not null check (quantity_delta <> 0),
  reason text not null default '' check (char_length(reason) <= 500),
  recorded_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  foreign key (unit_id, company_id) references public.units(id, company_id)
);

create index company_members_user_idx on public.company_members(user_id);
create index member_units_unit_idx on public.member_units(unit_id);
create index categories_company_idx on public.categories(company_id);
create index products_company_active_idx on public.products(company_id, active);
create index orders_company_unit_created_idx on public.orders(company_id, unit_id, created_at desc);
create index order_items_order_idx on public.order_items(order_id);
create index order_history_order_idx on public.order_status_history(order_id, changed_at);
create index payments_order_idx on public.payments(order_id, created_at);
create index inventory_movements_unit_product_idx on public.inventory_movements(unit_id, product_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger companies_updated_at before update on public.companies for each row execute function public.set_updated_at();
create trigger units_updated_at before update on public.units for each row execute function public.set_updated_at();
create trigger company_members_updated_at before update on public.company_members for each row execute function public.set_updated_at();
create trigger categories_updated_at before update on public.categories for each row execute function public.set_updated_at();
create trigger products_updated_at before update on public.products for each row execute function public.set_updated_at();
create trigger unit_settings_updated_at before update on public.unit_settings for each row execute function public.set_updated_at();
create trigger orders_updated_at before update on public.orders for each row execute function public.set_updated_at();
create trigger inventory_stock_updated_at before update on public.inventory_stock for each row execute function public.set_updated_at();

create or replace function public.record_product_price()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'INSERT' or new.price_cents is distinct from old.price_cents then
    insert into public.product_price_history (product_id, price_cents, recorded_by)
    values (new.id, new.price_cents, auth.uid());
  end if;
  return new;
end;
$$;

create trigger products_price_history after insert or update of price_cents on public.products
for each row execute function public.record_product_price();

create or replace function public.is_company_member(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = p_company_id and m.user_id = auth.uid() and m.status = 'active'
  );
$$;

create or replace function public.has_unit_access(p_unit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.member_units mu
    join public.company_members m on m.id = mu.member_id
    where mu.unit_id = p_unit_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function public.has_unit_permission(p_unit_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.member_units mu
    join public.company_members m on m.id = mu.member_id
    join public.units u on u.id = mu.unit_id
    left join public.member_permissions mp
      on mp.member_id = m.id and (mp.unit_id is null or mp.unit_id = p_unit_id)
      and mp.permission = p_permission and mp.granted
    where mu.unit_id = p_unit_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and not exists (
        select 1 from public.member_permissions denied
        where denied.member_id = m.id
          and (denied.unit_id = p_unit_id or denied.unit_id is null)
          and denied.permission = p_permission
          and not denied.granted
      )
      and (
        mp.id is not null
        or (m.role = 'owner')
        or (m.role = 'manager' and p_permission not in ('team:manage', 'settings:manage'))
        or (m.role = 'attendant' and p_permission in ('orders:view', 'orders:create', 'orders:update', 'products:view', 'payments:record'))
      )
  );
$$;

create or replace function public.has_company_permission(p_company_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.company_members m
    left join public.member_permissions mp
      on mp.member_id = m.id and mp.unit_id is null
      and mp.permission = p_permission and mp.granted
    where m.company_id = p_company_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and not exists (
        select 1 from public.member_permissions denied
        where denied.member_id = m.id
          and denied.unit_id is null
          and denied.permission = p_permission
          and not denied.granted
      )
      and (
        mp.id is not null
        or m.role = 'owner'
        or (m.role = 'manager' and p_permission not in ('team:manage', 'settings:manage'))
      )
  );
$$;

create or replace function public.create_order(
  p_unit_id uuid,
  p_channel public.order_channel,
  p_items jsonb,
  p_table_number integer default null,
  p_customer_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_company_id uuid;
  v_order_id uuid;
  v_order_number bigint;
  v_subtotal bigint := 0;
  v_fee bigint := 0;
  v_service_percent numeric(5,2);
  item record;
  product_row public.products%rowtype;
begin
  if auth.uid() is null or not public.has_unit_permission(p_unit_id, 'orders:create') then
    raise exception 'not authorized';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'order must contain at least one item';
  end if;

  select u.company_id, coalesce(s.service_fee_percent, 0)
    into v_company_id, v_service_percent
    from public.units u left join public.unit_settings s on s.unit_id = u.id
    where u.id = p_unit_id;
  if v_company_id is null then raise exception 'unit not found'; end if;
  if p_channel = 'table' and p_table_number is null then raise exception 'table number required'; end if;

  insert into public.unit_order_sequences(unit_id) values (p_unit_id) on conflict do nothing;
  select next_number into v_order_number from public.unit_order_sequences where unit_id = p_unit_id for update;
  update public.unit_order_sequences set next_number = next_number + 1 where unit_id = p_unit_id;

  insert into public.orders(company_id, unit_id, order_number, channel, table_number, customer_name, subtotal_cents, service_fee_cents, total_cents)
  values (v_company_id, p_unit_id, v_order_number, p_channel, p_table_number, nullif(btrim(p_customer_name), ''), 0, 0, 0)
  returning id into v_order_id;

  for item in select * from jsonb_to_recordset(p_items) as x(product_id uuid, quantity integer) loop
    if item.quantity is null or item.quantity <= 0 then raise exception 'quantity must be positive'; end if;
    select * into product_row from public.products where id = item.product_id and company_id = v_company_id and active for update;
    if not found then raise exception 'product is unavailable'; end if;
    v_subtotal := v_subtotal + product_row.price_cents * item.quantity;
    insert into public.order_items(order_id, product_id, product_name_snapshot, unit_price_cents_snapshot, quantity)
    values (v_order_id, product_row.id, product_row.name, product_row.price_cents, item.quantity);
  end loop;
  if v_subtotal <= 0 then raise exception 'order subtotal must be positive'; end if;
  v_fee := round(v_subtotal * v_service_percent / 100);
  update public.orders set subtotal_cents = v_subtotal, service_fee_cents = v_fee, total_cents = v_subtotal + v_fee where id = v_order_id;
  insert into public.order_status_history(order_id, to_status, changed_by) values (v_order_id, 'new', auth.uid());
  return v_order_id;
exception when others then
  raise;
end;
$$;

create or replace function public.transition_order(
  p_order_id uuid,
  p_next_status public.order_status,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  current_order public.orders%rowtype;
  allowed boolean := false;
  needed_permission text := 'orders:update';
begin
  select * into current_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;
  if p_next_status = 'cancelled' then needed_permission := 'orders:cancel'; end if;
  if not public.has_unit_permission(current_order.unit_id, needed_permission) then raise exception 'not authorized'; end if;
  allowed := (current_order.status = 'new' and p_next_status in ('preparing', 'cancelled'))
          or (current_order.status = 'preparing' and p_next_status in ('ready', 'cancelled'))
          or (current_order.status = 'ready' and p_next_status in ('delivered', 'cancelled'));
  if not allowed then raise exception 'invalid order transition'; end if;
  if p_next_status = 'cancelled' and char_length(btrim(coalesce(p_reason, ''))) = 0 then raise exception 'cancellation reason required'; end if;
  update public.orders set status = p_next_status where id = p_order_id;
  insert into public.order_status_history(order_id, from_status, to_status, reason, changed_by)
  values (p_order_id, current_order.status, p_next_status, nullif(btrim(p_reason), ''), auth.uid());
  if p_next_status = 'cancelled' then
    insert into public.order_cancellations(order_id, reason, cancelled_by) values (p_order_id, btrim(p_reason), auth.uid());
  end if;
end;
$$;

create or replace function public.record_payment(
  p_order_id uuid,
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
  o public.orders%rowtype;
  cash_session public.cash_sessions%rowtype;
  paid bigint;
  payment_id uuid;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order not found'; end if;
  if not public.has_unit_permission(o.unit_id, 'payments:record') then raise exception 'not authorized'; end if;
  if p_amount_cents <= 0 then raise exception 'payment amount must be positive'; end if;
  select coalesce(sum(amount_cents), 0) into paid from public.payments where order_id = p_order_id;
  if paid + p_amount_cents > o.total_cents then raise exception 'payment exceeds order total'; end if;
  if p_method = 'cash' and p_received_cents < p_amount_cents then raise exception 'cash received is insufficient'; end if;
  if p_method = 'cash' then
    select * into cash_session from public.cash_sessions where unit_id = o.unit_id and closed_at is null for update;
    if not found then raise exception 'an open cash session is required'; end if;
  end if;
  insert into public.payments(order_id, company_id, unit_id, method, amount_cents, received_cents, change_cents, cash_session_id)
  values (o.id, o.company_id, o.unit_id, p_method, p_amount_cents, case when p_method = 'cash' then p_received_cents else 0 end, case when p_method = 'cash' then p_received_cents - p_amount_cents else 0 end, cash_session.id)
  returning id into payment_id;
  if p_method = 'cash' then
    insert into public.cash_movements(cash_session_id, company_id, unit_id, movement_type, amount_cents, order_id, description)
    values (cash_session.id, o.company_id, o.unit_id, 'sale', p_amount_cents, o.id, 'Pagamento do pedido');
  end if;
  update public.orders
  set payment_status = (case when paid + p_amount_cents = o.total_cents then 'paid' else 'partial' end)::public.payment_status
  where id = o.id;
  return payment_id;
end;
$$;

create or replace function public.adjust_inventory(
  p_unit_id uuid,
  p_product_id uuid,
  p_quantity_delta numeric,
  p_movement_type public.inventory_movement_type,
  p_reason text default ''
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  company_id uuid;
  current_quantity numeric;
begin
  if not public.has_unit_permission(p_unit_id, 'inventory:manage') then raise exception 'not authorized'; end if;
  select u.company_id into company_id from public.units u join public.products p on p.company_id = u.company_id where u.id = p_unit_id and p.id = p_product_id;
  if company_id is null then raise exception 'product or unit not found'; end if;
  insert into public.inventory_stock(unit_id, product_id, quantity) values (p_unit_id, p_product_id, 0) on conflict do nothing;
  select quantity into current_quantity from public.inventory_stock where unit_id = p_unit_id and product_id = p_product_id for update;
  if current_quantity + p_quantity_delta < 0 then raise exception 'insufficient stock'; end if;
  update public.inventory_stock set quantity = current_quantity + p_quantity_delta where unit_id = p_unit_id and product_id = p_product_id;
  insert into public.inventory_movements(company_id, unit_id, product_id, movement_type, quantity_delta, reason)
  values (company_id, p_unit_id, p_product_id, p_movement_type, p_quantity_delta, coalesce(p_reason, ''));
end;
$$;

create or replace function public.open_cash_session(
  p_unit_id uuid,
  p_opening_amount_cents bigint default 0
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_company_id uuid;
  v_session_id uuid;
begin
  if p_opening_amount_cents < 0 or not public.has_unit_permission(p_unit_id, 'cash:manage') then
    raise exception 'not authorized or invalid opening amount';
  end if;
  select company_id into v_company_id from public.units where id = p_unit_id;
  if v_company_id is null then raise exception 'unit not found'; end if;
  insert into public.cash_sessions(company_id, unit_id, opening_amount_cents)
  values (v_company_id, p_unit_id, p_opening_amount_cents)
  returning id into v_session_id;
  if p_opening_amount_cents > 0 then
    insert into public.cash_movements(cash_session_id, company_id, unit_id, movement_type, amount_cents, description)
    values (v_session_id, v_company_id, p_unit_id, 'opening', p_opening_amount_cents, 'Abertura de caixa');
  end if;
  return v_session_id;
exception
  when unique_violation then
    raise exception 'an open cash session already exists for this unit';
end;
$$;

create or replace function public.record_cash_movement(
  p_cash_session_id uuid,
  p_movement_type public.cash_movement_type,
  p_amount_cents bigint,
  p_description text default ''
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_session public.cash_sessions%rowtype;
  v_movement_id uuid;
begin
  select * into v_session from public.cash_sessions where id = p_cash_session_id for update;
  if not found or v_session.closed_at is not null then raise exception 'cash session is not open'; end if;
  if not public.has_unit_permission(v_session.unit_id, 'cash:manage') or p_amount_cents = 0 then
    raise exception 'not authorized or invalid movement amount';
  end if;
  insert into public.cash_movements(cash_session_id, company_id, unit_id, movement_type, amount_cents, description)
  values (v_session.id, v_session.company_id, v_session.unit_id, p_movement_type, p_amount_cents, coalesce(btrim(p_description), ''))
  returning id into v_movement_id;
  return v_movement_id;
end;
$$;

create or replace function public.close_cash_session(
  p_cash_session_id uuid,
  p_closing_amount_cents bigint
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_session public.cash_sessions%rowtype;
begin
  select * into v_session from public.cash_sessions where id = p_cash_session_id for update;
  if not found or v_session.closed_at is not null then raise exception 'cash session is not open'; end if;
  if p_closing_amount_cents < 0 or not public.has_unit_permission(v_session.unit_id, 'cash:manage') then
    raise exception 'not authorized or invalid closing amount';
  end if;
  update public.cash_sessions
  set closed_by = auth.uid(), closed_at = now(), closing_amount_cents = p_closing_amount_cents
  where id = v_session.id;
  if p_closing_amount_cents > 0 then
    insert into public.cash_movements(cash_session_id, company_id, unit_id, movement_type, amount_cents, description)
    values (v_session.id, v_session.company_id, v_session.unit_id, 'closing', p_closing_amount_cents, 'Fechamento de caixa');
  end if;
end;
$$;

-- No API role may bypass RLS. RPCs above are the only write path for immutable
-- order transitions, payments, and inventory adjustments.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
grant insert on public.companies, public.units, public.company_members, public.member_units, public.member_permissions,
  public.categories, public.products, public.unit_settings to authenticated;
grant update on public.units, public.company_members, public.member_units, public.member_permissions,
  public.categories, public.products, public.unit_settings to authenticated;
revoke update on public.company_members from authenticated;
grant update (title) on public.company_members to authenticated;
grant execute on function public.create_order(uuid, public.order_channel, jsonb, integer, text) to authenticated;
grant execute on function public.transition_order(uuid, public.order_status, text) to authenticated;
grant execute on function public.record_payment(uuid, public.payment_method, bigint, bigint) to authenticated;
grant execute on function public.adjust_inventory(uuid, uuid, numeric, public.inventory_movement_type, text) to authenticated;
grant execute on function public.open_cash_session(uuid, bigint) to authenticated;
grant execute on function public.record_cash_movement(uuid, public.cash_movement_type, bigint, text) to authenticated;
grant execute on function public.close_cash_session(uuid, bigint) to authenticated;
grant execute on function public.is_company_member(uuid) to authenticated;
grant execute on function public.has_unit_access(uuid) to authenticated;
grant execute on function public.has_unit_permission(uuid, text) to authenticated;
grant execute on function public.has_company_permission(uuid, text) to authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.record_product_price() from public, anon, authenticated;
revoke execute on function public.is_company_member(uuid) from public, anon;
revoke execute on function public.has_unit_access(uuid) from public, anon;
revoke execute on function public.has_unit_permission(uuid, text) from public, anon;
revoke execute on function public.has_company_permission(uuid, text) from public, anon;
revoke update, delete on public.orders, public.order_items, public.order_status_history, public.order_cancellations,
  public.payments, public.cash_movements, public.inventory_movements, public.product_price_history from authenticated;
revoke insert on public.payments from authenticated;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'companies', 'units', 'company_members', 'member_units', 'member_permissions',
    'categories', 'products', 'product_price_history', 'unit_settings',
    'unit_order_sequences', 'orders', 'order_items', 'order_status_history',
    'order_cancellations', 'cash_sessions', 'cash_movements', 'payments',
    'inventory_stock', 'inventory_movements'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('alter table public.%I force row level security', table_name);
  end loop;
end;
$$;

create policy companies_read on public.companies for select to authenticated using (public.is_company_member(id) or created_by = auth.uid());
create policy companies_create on public.companies for insert to authenticated with check (created_by = auth.uid());
create policy companies_update on public.companies for update to authenticated using (public.has_company_permission(id, 'settings:manage')) with check (public.has_company_permission(id, 'settings:manage'));

create policy units_read on public.units for select to authenticated using (public.has_unit_access(id));
create policy units_create on public.units for insert to authenticated with check (public.has_company_permission(company_id, 'settings:manage'));
create policy units_update on public.units for update to authenticated using (public.has_company_permission(company_id, 'settings:manage')) with check (public.has_company_permission(company_id, 'settings:manage'));

create policy members_read on public.company_members for select to authenticated using (public.is_company_member(company_id));
create policy members_create on public.company_members for insert to authenticated with check (public.has_company_permission(company_id, 'team:manage') or exists (select 1 from public.companies c where c.id = company_id and c.created_by = auth.uid()));
create policy members_update on public.company_members for update to authenticated using (public.has_company_permission(company_id, 'team:manage')) with check (public.has_company_permission(company_id, 'team:manage'));

create policy member_units_read on public.member_units for select to authenticated using (exists (select 1 from public.company_members m join public.units u on u.id = unit_id and u.company_id = m.company_id where m.id = member_id and public.is_company_member(m.company_id)));
create policy member_units_manage on public.member_units for all to authenticated
using (exists (select 1 from public.company_members m where m.id = member_id and public.has_company_permission(m.company_id, 'team:manage')))
with check (exists (
  select 1
  from public.company_members m
  join public.units u on u.id = unit_id and u.company_id = m.company_id
  where m.id = member_id and public.has_company_permission(m.company_id, 'team:manage')
));

create policy member_permissions_read on public.member_permissions for select to authenticated using (exists (select 1 from public.company_members m where m.id = member_id and public.is_company_member(m.company_id)));
create policy member_permissions_manage on public.member_permissions for all to authenticated
using (exists (select 1 from public.company_members m where m.id = member_id and public.has_company_permission(m.company_id, 'team:manage')))
with check (exists (
  select 1
  from public.company_members m
  left join public.units u on u.id = unit_id
  where m.id = member_id
    and (unit_id is null or u.company_id = m.company_id)
    and public.has_company_permission(m.company_id, 'team:manage')
));

create policy categories_read on public.categories for select to authenticated using (public.has_company_permission(company_id, 'products:view'));
create policy categories_create on public.categories for insert to authenticated with check (public.has_company_permission(company_id, 'products:edit'));
create policy categories_update on public.categories for update to authenticated using (public.has_company_permission(company_id, 'products:edit')) with check (public.has_company_permission(company_id, 'products:edit'));

create policy products_read on public.products for select to authenticated using (public.has_company_permission(company_id, 'products:view'));
create policy products_create on public.products for insert to authenticated with check (public.has_company_permission(company_id, 'products:edit'));
create policy products_update on public.products for update to authenticated using (public.has_company_permission(company_id, 'products:edit')) with check (public.has_company_permission(company_id, 'products:edit'));

create policy price_history_read on public.product_price_history for select to authenticated using (exists (select 1 from public.products p where p.id = product_id and public.has_company_permission(p.company_id, 'products:view')));
create policy settings_read on public.unit_settings for select to authenticated using (public.has_unit_access(unit_id));
create policy settings_create on public.unit_settings for insert to authenticated with check (exists (select 1 from public.units u where u.id = unit_id and public.has_unit_permission(u.id, 'settings:manage')));
create policy settings_update on public.unit_settings for update to authenticated using (public.has_unit_permission(unit_id, 'settings:manage')) with check (public.has_unit_permission(unit_id, 'settings:manage'));

create policy orders_read on public.orders for select to authenticated using (public.has_unit_permission(unit_id, 'orders:view'));
create policy order_items_read on public.order_items for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and public.has_unit_permission(o.unit_id, 'orders:view')));
create policy order_history_read on public.order_status_history for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and public.has_unit_permission(o.unit_id, 'orders:view')));
create policy cancellations_read on public.order_cancellations for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and public.has_unit_permission(o.unit_id, 'orders:view')));
create policy payments_read on public.payments for select to authenticated using (public.has_unit_permission(unit_id, 'orders:view'));
create policy payments_create on public.payments for insert to authenticated with check (public.has_unit_permission(unit_id, 'payments:record'));
create policy cash_sessions_read on public.cash_sessions for select to authenticated using (public.has_unit_permission(unit_id, 'cash:manage'));
create policy cash_movements_read on public.cash_movements for select to authenticated using (public.has_unit_permission(unit_id, 'cash:manage'));
create policy inventory_read on public.inventory_stock for select to authenticated using (public.has_unit_permission(unit_id, 'inventory:manage'));
create policy inventory_movements_read on public.inventory_movements for select to authenticated using (public.has_unit_permission(unit_id, 'inventory:manage'));
