-- 0004: prikazi za dashboard (security_invoker: važe ista RLS pravila kao za tabele). Rashodi su negativni.
create view v_expense_lines with (security_invoker = true) as
  select t.id as transaction_id, null::int as bill_id, t.booked_on as day, coalesce(s.location_id, t.location_id) as location_id,
         t.category_id, t.card_id, t.kind, t.merchant, coalesce(s.amount_rsd, t.amount_rsd) as amount_rsd
  from transactions t left join transaction_splits s on s.transaction_id = t.id
  where t.class = 'expense' and t.deleted_at is null
  union all
  select null, b.id, coalesce(b.paid_on, b.period), b.location_id, b.category_id, null, 'racun', null,
         -round(coalesce(b.amount_paid, b.amount_due) * case when b.currency = 'RSD' then 1 else b.fx_rate end, 2)
  from bills b
  where b.deleted_at is null and b.status in ('placen','delimicno')
    and not exists (select 1 from transactions t where t.bill_id = b.id and t.deleted_at is null and t.class = 'expense')
    and not exists (select 1 from coverage_months c where c.month = date_trunc('month', coalesce(b.paid_on, b.period))::date)
  union all
  select null, null, ca.day, ca.location_id, ca.category_id, ca.card_id, 'raspodela', null, -ca.amount_rsd
  from cash_allocations ca where ca.deleted_at is null
  union all
  select null, null, ca.day, ca.source_location_id, (select id from categories where name = 'Gotovina (bankomat)'), ca.card_id, 'raspodela', null, ca.amount_rsd
  from cash_allocations ca where ca.deleted_at is null;

create view v_income_lines with (security_invoker = true) as
  select id as transaction_id, booked_on as day, location_id, category_id, card_id, kind, amount_rsd
  from transactions where class = 'income' and deleted_at is null;
