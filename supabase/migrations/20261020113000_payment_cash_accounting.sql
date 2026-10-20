-- Non-cash receipts require an open operational session but do not change
-- the physical cash balance. Only cash receipts create a cash sale movement.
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
  select * into cash_session from public.cash_sessions where unit_id = o.unit_id and closed_at is null for update;
  if not found then raise exception 'an open cash session is required'; end if;
  select coalesce(sum(amount_cents), 0) into paid from public.payments where order_id = p_order_id;
  if paid + p_amount_cents > o.total_cents then raise exception 'payment exceeds order total'; end if;
  if p_method = 'cash' and p_received_cents < p_amount_cents then raise exception 'cash received is insufficient'; end if;
  insert into public.payments(order_id, company_id, unit_id, method, amount_cents, received_cents, change_cents, cash_session_id)
  values (
    o.id, o.company_id, o.unit_id, p_method, p_amount_cents,
    case when p_method = 'cash' then p_received_cents else 0 end,
    case when p_method = 'cash' then p_received_cents - p_amount_cents else 0 end,
    case when p_method = 'cash' then cash_session.id else null end
  )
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
