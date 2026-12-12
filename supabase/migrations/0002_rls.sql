-- 0002: pravila pristupa (odluke 5, 12, 16, 17, 19). Sve zabranjeno osim izričito dozvoljenog.

create function is_admin() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
     and coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', '') = 'aal2' $$;

do $$ declare t text; begin
  foreach t in array array['profiles','locations','categories','cards','payees','rules','bank_accounts',
    'statements','statement_files','coverage_months','bills','cheques','transactions','transaction_splits','cash_allocations'] loop
    execute format('alter table %I enable row level security; alter table %I force row level security;', t, t);
    execute format('create policy admin_all on %I for all to authenticated using (is_admin()) with check (is_admin());', t);
  end loop; end $$;

create policy self_read on profiles for select to authenticated using (id = auth.uid());
create policy ref_read on locations  for select to authenticated using (true);
create policy ref_read on categories for select to authenticated using (true);
create policy ref_read on cards      for select to authenticated using (true);
create policy ref_read on payees     for select to authenticated using (true);  -- ime obrisanog primaoca ostaje vidljivo; izbor u UI skriva obrisane
create policy member_payees_insert on payees for insert to authenticated with check (true);
create policy ref_read on rules      for select to authenticated using (deleted_at is null);
create policy coverage_read on coverage_months for select to authenticated using (true);

create policy member_bills_read on bills for select to authenticated
  using (deleted_at is null or (created_by = auth.uid() and deleted_at > now() - interval '30 days'));
create policy member_bills_insert on bills for insert to authenticated with check (source = 'rucno'
  and (select kind from categories where id = category_id) not in ('prihod','interni'));
create policy member_bills_update on bills for update to authenticated
  using (deleted_at is null or (created_by = auth.uid() and deleted_at > now() - interval '30 days'))
  with check ((deleted_at is null or created_by = auth.uid())
    and (select kind from categories where id = category_id) not in ('prihod','interni'));

create policy member_cheques_read on cheques for select to authenticated using (deleted_at is null);

create policy member_cash_read on cash_allocations for select to authenticated
  using (deleted_at is null or (created_by = auth.uid() and deleted_at > now() - interval '30 days'));
create policy member_cash_insert on cash_allocations for insert to authenticated
  with check ((select kind from categories where id = category_id) not in ('prihod','interni'));
create policy member_cash_update on cash_allocations for update to authenticated
  using (created_by = auth.uid() and (deleted_at is null or deleted_at > now() - interval '30 days'))
  with check (created_by = auth.uid() and (select kind from categories where id = category_id) not in ('prihod','interni'));

create policy member_expense_read on transactions for select to authenticated
  using (class = 'expense' and deleted_at is null);
create policy member_split_read on transaction_splits for select to authenticated
  using (exists (select 1 from transactions t where t.id = transaction_id and t.class = 'expense' and t.deleted_at is null));

-- Podela troška po lokacijama u jednoj transakciji baze; prazan niz = povratak na nepodeljeno.
create function set_splits(tx bigint, parts jsonb) returns void language plpgsql security invoker set search_path = public as $$
begin
  delete from transaction_splits where transaction_id = tx;
  insert into transaction_splits (transaction_id, location_id, amount_rsd)
  select tx, p.location_id, p.amount_rsd from jsonb_to_recordset(parts) as p(location_id smallint, amount_rsd numeric);
end $$;
