create table public.payment_refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  company_id uuid not null references public.companies(id) on delete restrict,
  unit_id uuid not null references public.units(id) on delete restrict,
  amount_cents bigint not null check (amount_cents > 0),
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  recorded_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  foreign key (unit_id, company_id) references public.units(id, company_id)
);

create index payment_refunds_payment_idx on public.payment_refunds(payment_id, created_at);

revoke all on public.payment_refunds from anon, authenticated;
grant select on public.payment_refunds to authenticated;

alter table public.payment_refunds enable row level security;
alter table public.payment_refunds force row level security;

create policy payment_refunds_read on public.payment_refunds
for select to authenticated
using (public.has_unit_permission(unit_id, 'orders:view'));

create or replace function public.record_payment_refund(
  p_payment_id uuid,
  p_amount_cents bigint,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_payment public.payments%rowtype;
  v_refunded bigint;
  v_refund_id uuid;
begin
  select * into v_payment from public.payments where id = p_payment_id for update;
  if not found then raise exception 'payment not found'; end if;
  if not public.has_unit_permission(v_payment.unit_id, 'payments:record') then raise exception 'not authorized'; end if;
  if p_amount_cents <= 0 or char_length(btrim(coalesce(p_reason, ''))) = 0 then
    raise exception 'refund amount and reason are required';
  end if;
  select coalesce(sum(amount_cents), 0) into v_refunded
  from public.payment_refunds
  where payment_id = v_payment.id;
  if v_refunded + p_amount_cents > v_payment.amount_cents then
    raise exception 'refund exceeds payment amount';
  end if;
  insert into public.payment_refunds(payment_id, order_id, company_id, unit_id, amount_cents, reason)
  values (v_payment.id, v_payment.order_id, v_payment.company_id, v_payment.unit_id, p_amount_cents, btrim(p_reason))
  returning id into v_refund_id;
  if v_refunded + p_amount_cents = v_payment.amount_cents then
    update public.orders
    set payment_status = 'refunded'
    where id = v_payment.order_id
      and not exists (
        select 1 from public.payments p
        where p.order_id = v_payment.order_id
          and p.id <> v_payment.id
          and p.amount_cents > coalesce((select sum(r.amount_cents) from public.payment_refunds r where r.payment_id = p.id), 0)
      );
  end if;
  return v_refund_id;
end;
$$;

grant execute on function public.record_payment_refund(uuid, bigint, text) to authenticated;
