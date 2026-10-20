begin;

select plan(83);

select has_table('public', 'companies', 'companies table exists');
select has_table('public', 'orders', 'orders table exists');
select has_table('public', 'order_items', 'order items table exists');
select has_table('public', 'payments', 'payments table exists');
select has_table('public', 'inventory_stock', 'inventory stock table exists');
select has_table('public', 'member_units', 'unit membership table exists');
select has_table('public', 'tabs', 'tabs table exists');
select has_table('public', 'tab_orders', 'tab orders table exists');
select has_table('public', 'payment_refunds', 'payment refunds table exists');

select policies_are('public', 'orders', array['orders_read'], 'orders expose only the explicit read policy');
select policies_are('public', 'products', array['products_read', 'products_create', 'products_update'], 'products have explicit tenant policies');
select policies_are('public', 'company_members', array['members_read', 'members_create', 'members_update'], 'members have explicit tenant policies');

select has_function('public', 'create_order', array['uuid', 'public.order_channel', 'jsonb', 'integer', 'text'], 'order creation is transactional RPC');
select has_function('public', 'record_payment', array['uuid', 'public.payment_method', 'bigint', 'bigint'], 'payment recording is transactional RPC');
select has_function('public', 'adjust_inventory', array['uuid', 'uuid', 'numeric', 'public.inventory_movement_type', 'text'], 'inventory adjustment is transactional RPC');
select has_function('public', 'open_cash_session', array['uuid', 'bigint'], 'cash opening is transactional RPC');
select has_function('public', 'record_cash_movement', array['uuid', 'public.cash_movement_type', 'bigint', 'text'], 'cash movement is transactional RPC');
select has_function('public', 'close_cash_session', array['uuid', 'bigint'], 'cash closing is transactional RPC');
select has_function('public', 'create_initial_workspace', array['text', 'text', 'text', 'jsonb'], 'onboarding is an authenticated transactional RPC');
select has_function('public', 'has_unit_access', array['uuid'], 'unit access is checked independently from company membership');
select has_function('public', 'open_tab', array['uuid', 'text', 'text', 'integer'], 'tab opening is transactional RPC');
select has_function('public', 'attach_order_to_tab', array['uuid', 'uuid'], 'tab order association is transactional RPC');
select has_function('public', 'record_tab_payment', array['uuid', 'public.payment_method', 'bigint', 'bigint'], 'tab payment is transactional RPC');
select has_function('public', 'close_tab', array['uuid'], 'tab closing is transactional RPC');
select has_function('public', 'update_unit_features', array['uuid', 'boolean', 'boolean'], 'unit tab settings are permissioned RPC');
select has_function('public', 'record_payment_refund', array['uuid', 'bigint', 'text'], 'payment refunds are transactional RPC');
select has_function('public', 'manage_company_member', array['uuid', 'public.member_role', 'public.member_status', 'text'], 'member management is a protected RPC');
select has_function('public', 'create_member_invitation', array['text', 'public.member_role', 'uuid[]', 'integer'], 'invitation creation is a protected RPC');
select has_function('public', 'accept_member_invitation', array['text'], 'invitation acceptance is a protected RPC');
select has_function('public', 'cancel_member_invitation', array['uuid'], 'invitation cancellation is a protected RPC');

insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at)
values
  ('00000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated', 'rls-a@example.test', 'not-used', now()),
  ('00000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated', 'rls-b@example.test', 'not-used', now()),
  ('00000000-0000-0000-0000-000000000003', 'authenticated', 'authenticated', 'rls-none@example.test', 'not-used', now()),
  ('00000000-0000-0000-0000-000000000004', 'authenticated', 'authenticated', 'rls-owner-2@example.test', 'not-used', now()),
  ('00000000-0000-0000-0000-000000000005', 'authenticated', 'authenticated', 'rls-invite@example.test', 'not-used', now());

insert into public.companies (id, name, created_by)
values
  ('10000000-0000-0000-0000-000000000001', 'Empresa A', '00000000-0000-0000-0000-000000000001'),
  ('10000000-0000-0000-0000-000000000002', 'Empresa B', '00000000-0000-0000-0000-000000000002');

insert into public.units (id, company_id, name)
values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Unidade A'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'Unidade B'),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', 'Unidade A sem acesso');

insert into public.company_members (id, company_id, user_id, role)
values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'owner'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'owner'),
  ('30000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 'owner');

insert into public.member_units (member_id, unit_id)
values
  ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002'),
  ('30000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000001');

insert into public.unit_settings (unit_id, uses_tabs, uses_tables)
values ('20000000-0000-0000-0000-000000000001', true, true),
       ('20000000-0000-0000-0000-000000000002', true, true);

insert into public.products (id, company_id, name, sku, price_cents)
values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Produto A', 'A-001', 1000),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'Produto B', 'B-001', 2000);

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select is((select count(*)::integer from public.companies), 1, 'member reads only its company');
select is((select count(*)::integer from public.products), 1, 'member reads only its products');
select is((select count(*)::integer from public.units), 1, 'member reads only its units');
select is((select count(*)::integer from public.products where company_id = '10000000-0000-0000-0000-000000000002'), 0, 'cross-tenant product is not visible');
select is((select count(*)::integer from public.tabs), 0, 'unopened tabs are not visible before creation');
select throws_ok(
  $$insert into public.products (company_id, name, sku, price_cents)
    values ('10000000-0000-0000-0000-000000000002', 'Produto indevido', 'X-001', 100)$$,
  '42501',
  'new row violates row-level security policy for table "products"',
  'member cannot write a product in another tenant'
);
select throws_ok(
  $$update public.company_members
    set role = 'owner'
    where id = '30000000-0000-0000-0000-000000000001'$$,
  '42501',
  'permission denied for table company_members',
  'member cannot self-promote through a direct role update'
);
select throws_ok(
  $$insert into public.company_members (company_id, user_id, role)
    values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'owner')$$,
  '42501',
  'permission denied for table company_members',
  'member cannot create an owner membership through direct insert'
);
select lives_ok(
  $$select public.manage_company_member('30000000-0000-0000-0000-000000000001', 'owner', 'active', 'Responsável')$$,
  'owner can keep its own membership active'
);
select throws_ok(
  $$select public.manage_company_member('30000000-0000-0000-0000-000000000001', 'manager', 'active', 'Gerente')$$,
  'P0001',
  'owner cannot remove own access',
  'owner cannot remove its own access'
);
select lives_ok(
  $$select public.manage_company_member('30000000-0000-0000-0000-000000000003', 'owner', 'suspended', 'Responsável')$$,
  'owner can suspend another owner while a second owner remains'
);
select throws_ok(
  $$select public.manage_company_member('30000000-0000-0000-0000-000000000003', 'manager', 'suspended', 'Gerente')$$,
  'P0001',
  'the last owner cannot be changed',
  'last active owner cannot be removed'
);
select throws_ok(
  $$select public.create_order(
    '20000000-0000-0000-0000-000000000002',
    'counter',
    '[{"product_id":"40000000-0000-0000-0000-000000000002","quantity":1}]'::jsonb
  )$$,
  'P0001',
  'not authorized',
  'member cannot create an order in another tenant'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select is((select count(*)::integer from public.companies), 0, 'unassociated user reads no companies');
select is((select count(*)::integer from public.products), 0, 'unassociated user reads no products');
select throws_ok(
  $$select public.create_order(
    '20000000-0000-0000-0000-000000000001',
    'counter',
    '[{"product_id":"40000000-0000-0000-0000-000000000001","quantity":1}]'::jsonb
  )$$,
  'P0001',
  'not authorized',
  'unassociated user cannot create an order'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
create temporary table test_order_ids (id uuid primary key);
insert into test_order_ids
select public.create_order(
  '20000000-0000-0000-0000-000000000001',
  'counter',
  '[{"product_id":"40000000-0000-0000-0000-000000000001","quantity":1}]'::jsonb
);
select is((select total_cents from public.orders where id = (select id from test_order_ids)), 1000::bigint, 'order total is calculated in cents');
select is((select order_number from public.orders where id = (select id from test_order_ids)), 1::bigint, 'first order receives sequence number one');
select lives_ok(
  $$select public.transition_order((select id from test_order_ids), 'preparing', null)$$,
  'valid order transition succeeds'
);
select throws_ok(
  $$select public.transition_order((select id from test_order_ids), 'delivered', null)$$,
  'P0001',
  'invalid order transition',
  'invalid order transition is rejected'
);
select lives_ok(
  $$select public.open_cash_session('20000000-0000-0000-0000-000000000001', 1000)$$,
  'cash session opens'
);
select lives_ok(
  $$select public.record_payment((select id from test_order_ids), 'cash', 500, 600)$$,
  'partial cash payment records received amount and change'
);
select is((select payment_status::text from public.orders where id = (select id from test_order_ids)), 'partial', 'partial payment updates order status');
create temporary table test_tab_ids (id uuid primary key);
insert into test_tab_ids select public.open_tab('20000000-0000-0000-0000-000000000001', 'MESA-01', 'Cliente teste', 1);
select throws_ok(
  $$select public.open_tab('20000000-0000-0000-0000-000000000001', 'MESA-01', null, null)$$,
  'P0001',
  'an open tab with this code already exists',
  'duplicate open tab code is rejected'
);
select throws_ok(
  $$select public.open_tab('20000000-0000-0000-0000-000000000002', 'OUTRA-UNIDADE', null, null)$$,
  'P0001',
  'not authorized',
  'tab opening cannot cross unit authorization'
);
select lives_ok(
  $$select public.attach_order_to_tab((select id from test_tab_ids), (select id from test_order_ids))$$,
  'order can be associated with an open tab'
);
select lives_ok(
  $$select public.record_tab_payment((select id from test_tab_ids), 'pix', 500, 0)$$,
  'tab accepts a partial remaining payment'
);
select is(
  (select count(*)::integer from public.cash_movements where order_id = (select id from test_order_ids)),
  1,
  'non-cash payment does not increase physical cash'
);
select throws_ok(
  $$select public.record_tab_payment((select id from test_tab_ids), 'pix', 1, 0)$$,
  'P0001',
  'payment exceeds tab balance',
  'tab rejects payment above remaining balance'
);
select lives_ok(
  $$select public.close_tab((select id from test_tab_ids))$$,
  'fully paid tab can be closed'
);
select lives_ok(
  $$select public.record_payment_refund((select id from public.payments where order_id = (select id from test_order_ids) limit 1), 100, 'Cliente solicitou devolução parcial')$$,
  'authorized operator can record a partial refund'
);
select is(
  (select sum(amount_cents)::bigint from public.payment_refunds where order_id = (select id from test_order_ids)),
  100::bigint,
  'refund amount is persisted without changing the original payment'
);
select throws_ok(
  $$select public.record_payment_refund((select id from public.payments where order_id = (select id from test_order_ids) limit 1), 1000, 'Excede o pagamento')$$,
  'P0001',
  'refund exceeds payment amount',
  'refund above the remaining refundable amount is rejected'
);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select throws_ok(
  $$select public.manage_company_member('30000000-0000-0000-0000-000000000001', 'attendant', 'suspended', 'Indevido')$$,
  'P0001',
  'not authorized',
  'member cannot manage another company'
);
select is((select count(*)::integer from public.payment_refunds where company_id = '10000000-0000-0000-0000-000000000001'), 0, 'other company cannot read refunds');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select is((select status::text from public.tabs where id = (select id from test_tab_ids)), 'closed', 'tab status is closed after settlement');
select lives_ok(
  $$select public.update_unit_features('20000000-0000-0000-0000-000000000001', false, false)$$,
  'unit owner can disable tabs'
);
select throws_ok(
  $$select public.open_tab('20000000-0000-0000-0000-000000000001', 'DISABLED', null, null)$$,
  'P0001',
  'tabs are disabled for this unit',
  'disabled unit rejects tab opening'
);
select throws_ok(
  $$select public.record_payment((select id from test_order_ids), 'pix', 600, 0)$$,
  'P0001',
  'payment exceeds order total',
  'payment above order total is rejected'
);
select lives_ok(
  $$select public.adjust_inventory('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 5, 'purchase', 'test')$$,
  'inventory receipt succeeds'
);
select lives_ok(
  $$select public.adjust_inventory('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', -2, 'sale', 'test')$$,
  'inventory deduction succeeds'
);
select is((select quantity from public.inventory_stock where unit_id = '20000000-0000-0000-0000-000000000001' and product_id = '40000000-0000-0000-0000-000000000001'), 3::numeric, 'inventory is updated atomically');
select throws_ok(
  $$select public.adjust_inventory('20000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', -4, 'loss', 'test')$$,
  'P0001',
  'insufficient stock',
  'negative inventory is rejected'
);
select lives_ok(
  $$select public.close_cash_session((select id from public.cash_sessions where unit_id = '20000000-0000-0000-0000-000000000001'), 1100)$$,
  'cash session closes'
);
select lives_ok(
  $$select public.create_order(
    '20000000-0000-0000-0000-000000000001',
    'counter',
    '[{"product_id":"40000000-0000-0000-0000-000000000001","quantity":1}]'::jsonb
  )$$,
  'second order receives the next sequence safely'
);

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select lives_ok(
  $$select public.create_initial_workspace(
    'Empresa inicial',
    'Unidade inicial',
    '',
    '[{"name":"Produto inicial","price_cents":1500,"category_name":"Bebidas","description":""}]'::jsonb
  )$$,
  'authenticated user can create the initial workspace through the onboarding RPC'
);
select is((select count(*)::integer from public.companies where name = 'Empresa inicial'), 1, 'onboarding creates one tenant for the authenticated user');
select throws_ok(
  $$select public.create_initial_workspace('Outra empresa', 'Outra unidade', '', '[]'::jsonb)$$,
  'P0001',
  'workspace already exists',
  'repeated onboarding does not create a duplicate workspace'
);

create temp table test_invitation_ids (invitation_id uuid, token text, expires_at timestamptz);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select lives_ok(
  $$insert into test_invitation_ids
    select * from public.create_member_invitation(
      'rls-invite@example.test',
      'attendant',
      array['20000000-0000-0000-0000-000000000001']::uuid[],
      72
    )$$,
  'company owner can create an invitation'
);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select throws_ok(
  $$select public.accept_member_invitation((select token from test_invitation_ids))$$,
  'P0001',
  'invitation email does not match',
  'invitation cannot be accepted by a different email'
);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000005', true);
select lives_ok(
  $$select public.accept_member_invitation((select token from test_invitation_ids))$$,
  'invited user can accept an invitation'
);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select is(
  (select status::text from public.member_invitations where id = (select invitation_id from test_invitation_ids)),
  'accepted',
  'accepted invitation is marked as used'
);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000005', true);
select throws_ok(
  $$select public.accept_member_invitation((select token from test_invitation_ids))$$,
  'P0001',
  'invitation is no longer available',
  'accepted invitation cannot be reused'
);

select * from finish();
rollback;
