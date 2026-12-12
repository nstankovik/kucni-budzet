-- 0006: prava (poslednja migracija). anon i PUBLIC nemaju ništa; authenticated ima samo ono što RLS dalje sužava.
revoke all on all tables    in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
revoke all on all functions in schema public from anon, public;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function is_admin(), set_splits(bigint, jsonb) to authenticated;
revoke truncate, references, trigger on all tables in schema public from authenticated;
revoke insert, update, delete on audit_log from authenticated;
revoke update, delete on coverage_months, statement_files from authenticated;
alter default privileges in schema public revoke all on tables    from anon, public;
alter default privileges in schema public revoke all on sequences from anon, public;
alter default privileges in schema public revoke all on functions from anon, public;
