-- 0003: istorija izmena; upisuju je samo okidači, niko je ne može menjati.
create table audit_log (
  id bigserial primary key, table_name text not null, row_id text not null,
  action text not null check (action in ('INSERT','UPDATE','DELETE')),
  old_row jsonb, new_row jsonb, changed_by uuid, changed_at timestamptz not null default now()
);
create index on audit_log (table_name, row_id);
alter table audit_log enable row level security; alter table audit_log force row level security;
create policy admin_read on audit_log for select to authenticated using (is_admin());
create policy member_read on audit_log for select to authenticated using (
  table_name in ('bills','cash_allocations') or (table_name = 'transactions'
    and (old_row is null or old_row->>'class' = 'expense') and (new_row is null or new_row->>'class' = 'expense')));
revoke insert, update, delete, truncate on audit_log from authenticated, anon;

create function audit() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log(table_name, row_id, action, old_row, new_row, changed_by)
  values (tg_table_name, coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id'), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end, auth.uid());
  return coalesce(new, old);
end $$;

do $$ declare t text; begin
  foreach t in array array['transactions','transaction_splits','bills','cheques','cash_allocations','payees','rules','cards','profiles'] loop
    execute format('create trigger %I after insert or update or delete on %I for each row execute function audit()', t || '_audit', t);
  end loop; end $$;
