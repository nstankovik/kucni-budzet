-- Uloge kao na Supabase-u. Izvršava se kao superuser postgres; setup.sh pre toga briše bazu i ove uloge.
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit password :'authenticator_password';
grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login createrole password :'auth_admin_password';
alter role supabase_auth_admin set search_path = auth;
create schema if not exists auth authorization supabase_auth_admin;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- kao Supabase: novi objekti podrazumevano dostupni i anon ulozi; 0006_privileges.sql to izričito oduzima
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
