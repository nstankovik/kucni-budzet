-- 0001: tabele, okidači i pomoćne funkcije (plan: M1, odluke 8, 9, 13, 17–22)

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'member' check (role in ('admin','member')),
  created_at timestamptz not null default now()
);

create function handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, full_name) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create table locations (id smallint primary key, code text unique not null, name text not null);

create table categories (
  id serial primary key, name text unique not null, grp text not null,
  kind text not null check (kind in ('prihod','opex_fiksni','opex_varijabilni','povremeni','gotovina','bankarski','interni','ostalo'))  -- 'capex' dodaje migracija u Fazi 5
);

create table cards (
  id serial primary key, last4 char(4) unique not null, brand text not null,
  holder_id uuid references profiles(id), holder_name text not null,
  default_location_id smallint references locations(id)
);

create table payees (
  id serial primary key, name text not null, account_number text, model text, reference text,
  payment_code text, purpose text, match_pattern text,
  default_category_id int references categories(id), default_location_id smallint references locations(id),
  created_by uuid references profiles(id), created_at timestamptz not null default now(), deleted_at timestamptz
);

create table rules (
  id serial primary key, pattern text not null, merchant text, category_id int references categories(id),
  location_id smallint references locations(id), priority int not null default 5,
  source text not null check (source in ('seed','user')), created_by uuid references profiles(id),
  created_at timestamptz not null default now(), deleted_at timestamptz
);

create table bank_accounts (id serial primary key, number text unique not null, currency char(3) not null, label text not null);

create table statements (
  id serial primary key, bank_account_id int not null references bank_accounts(id),
  number int not null, period_from date not null, period_to date not null,
  opening numeric(14,2) not null, closing numeric(14,2) not null,
  outstanding_cheques jsonb not null default '[]',
  imported_by uuid references profiles(id), imported_at timestamptz not null default now(),
  unique (bank_account_id, number, period_from)
);

create table statement_files (
  sha256 text primary key, statement_id int not null references statements(id), imported_at timestamptz not null default now()
);

create table coverage_months (month date primary key);  -- puni okidač nad statements (samo RSD računi)

create function fill_coverage() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select currency from bank_accounts where id = new.bank_account_id) = 'RSD' then
    insert into coverage_months(month) values (date_trunc('month', new.period_from)::date) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger statements_coverage after insert on statements for each row execute function fill_coverage();

create table bills (
  id serial primary key, payee_id int references payees(id), category_id int not null references categories(id),
  location_id smallint not null references locations(id), period date not null,
  amount_due numeric(14,2), amount_paid numeric(14,2), currency char(3) not null default 'RSD',
  fx_rate numeric(12,6),  -- kurs za ne-RSD račune (unosi se pri pregledu)
  due_on date, paid_on date,
  status text not null check (status in ('neplacen','delimicno','placen','preplata')),
  source text not null check (source in ('excel','rucno')), note text,
  created_by uuid references profiles(id), updated_by uuid references profiles(id),
  created_at timestamptz not null default now(), deleted_at timestamptz
);

create table cheques (
  id serial primary key, number text unique not null, issued_on date not null, recipient text not null,
  purpose text, amount numeric(14,2), category_id int references categories(id), location_id smallint references locations(id),
  created_by uuid references profiles(id), created_at timestamptz not null default now(), deleted_at timestamptz
);

create table transactions (
  id bigserial primary key, statement_id int references statements(id),
  booked_on date not null, processed_on date,
  amount numeric(14,2) not null, currency char(3) not null default 'RSD', amount_rsd numeric(14,2) not null,
  kind text not null check (kind in ('kartica','nalog','cek','naknada','konverzija','gotovina','rucno','ostalo')),
  card_id int references cards(id), counterparty text, merchant text, description text,
  dedupe_key text unique,
  category_id int references categories(id), category_source text not null default 'default'
    check (category_source in ('manual','rule','bill','payee','seed','default')),
  location_id smallint not null references locations(id), location_source text not null default 'default'
    check (location_source in ('manual','rule','bill','payee','seed','address','card','default')),
  class text not null check (class in ('expense','income','internal')),
  payee_id int references payees(id), bill_id int references bills(id), cheque_id int references cheques(id),
  pair_id bigint references transactions(id), fx_cost_rsd numeric(14,2),
  source text not null check (source in ('izvod','rucno')),
  created_by uuid references profiles(id), updated_by uuid references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

create table transaction_splits (
  id bigserial primary key, transaction_id bigint not null references transactions(id) on delete cascade,
  location_id smallint not null references locations(id), amount_rsd numeric(14,2) not null
);

create table cash_allocations (
  id serial primary key, day date not null,
  source_location_id smallint not null references locations(id),  -- gde je gotovina podignuta
  location_id smallint not null references locations(id),         -- gde je potrošena
  category_id int not null references categories(id), card_id int references cards(id),
  amount_rsd numeric(14,2) not null check (amount_rsd > 0), note text,
  created_by uuid references profiles(id), updated_by uuid references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

create index on transactions (booked_on);
create index on transactions (class, booked_on);
create index on transactions (bill_id);
create index on bills (period);
create index on cash_allocations (day);

-- Podela: 0 podela ILI zbir podela = iznos transakcije (proverava se na kraju transakcije baze)
create function check_split_sum() returns trigger language plpgsql security definer set search_path = public as $$
declare tid bigint; n int; s numeric; amt numeric;
begin
  if tg_table_name = 'transactions' then tid := new.id; else tid := coalesce(new.transaction_id, old.transaction_id); end if;
  select count(*), coalesce(sum(amount_rsd), 0) into n, s from transaction_splits where transaction_id = tid;
  select amount_rsd into amt from transactions where id = tid;
  if n > 0 and amt is not null and s <> amt then
    raise exception 'Zbir podele (%) nije jednak iznosu (%)', s, amt;
  end if;
  return null;
end $$;
create constraint trigger splits_sum after insert or update or delete on transaction_splits
  deferrable initially deferred for each row execute function check_split_sum();
create constraint trigger transactions_split_sum after update of amount_rsd, class on transactions
  deferrable initially deferred for each row execute function check_split_sum();

-- Podele imaju smisla samo za rashode
create function clear_splits_on_class() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.class <> 'expense' then delete from transaction_splits where transaction_id = new.id; end if;
  return new;
end $$;
create trigger transactions_clear_splits before update of class on transactions
  for each row execute function clear_splits_on_class();

-- Autor i izvor postavlja baza, ne klijent (odluka 22)
create function set_actor() returns trigger language plpgsql security definer set search_path = public as $$
declare j jsonb := to_jsonb(new); o jsonb; uid uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    if j ? 'created_by' then j := jsonb_set(j, '{created_by}', coalesce(to_jsonb(uid), j->'created_by')); end if;
  else
    o := to_jsonb(old);
    if j ? 'created_by' then j := jsonb_set(j, '{created_by}', o->'created_by'); end if;
    if j ? 'updated_by' then j := jsonb_set(j, '{updated_by}', coalesce(to_jsonb(uid), 'null'::jsonb)); end if;
    if j ? 'updated_at' then j := jsonb_set(j, '{updated_at}', to_jsonb(now())); end if;
    if j ? 'source' and (j->>'source') is distinct from (o->>'source') then
      if not (tg_table_name = 'transactions' and o->>'source' = 'rucno' and j->>'source' = 'izvod'
              and j->>'statement_id' is not null) then
        j := jsonb_set(j, '{source}', o->'source');
      end if;
    end if;
  end if;
  new := jsonb_populate_record(new, j);
  return new;
end $$;

-- Meko brisanje: posle 30 dana obrisan red se više ne menja (ni vraćanje ni ponovno brisanje)
create function guard_restore() returns trigger language plpgsql as $$
begin
  if old.deleted_at is not null and old.deleted_at < now() - interval '30 days' then
    raise exception 'Rok za vraćanje (30 dana) je istekao';
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['bills','cheques','transactions','cash_allocations','payees','rules'] loop
    execute format('create trigger %I before insert or update on %I for each row execute function set_actor()', t || '_actor', t);
    execute format('create trigger %I before update on %I for each row execute function guard_restore()', t || '_guard_restore', t);
  end loop;
end $$;
