-- 0009: ček lista računa po lokaciji (redovi = stavke kao u Računi.xlsx). Vrednosti se čuvaju kao računi (bills).
create table checklist_items (
  id serial primary key,
  location_id smallint not null references locations(id),
  name text not null check (length(trim(name)) > 0),
  category_id int not null references categories(id),
  payee_id int references payees(id),
  sort int not null default 0,
  created_by uuid references profiles(id), updated_by uuid references profiles(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
alter table bills add column checklist_item_id int references checklist_items(id);
create index on bills (checklist_item_id, period);

alter table checklist_items enable row level security; alter table checklist_items force row level security;
create policy admin_all on checklist_items for all to authenticated using (is_admin()) with check (is_admin());
create policy member_read on checklist_items for select to authenticated using (deleted_at is null);
grant select, insert, update, delete on checklist_items to authenticated;
grant usage, select on sequence checklist_items_id_seq to authenticated;
revoke all on checklist_items from anon;

create trigger checklist_items_actor before insert or update on checklist_items for each row execute function set_actor();
create trigger checklist_items_guard_restore before update on checklist_items for each row execute function guard_restore();
create trigger checklist_items_audit after insert or update or delete on checklist_items for each row execute function audit();

-- Početne stavke prema tabeli: Valjevo (1) i Vranje (2).
insert into checklist_items (location_id, name, category_id, payee_id, sort)
select i.loc, i.name, c.id, p.id, i.sort
from (values
  (1, 'Struja', 'Struja', 'EPS AD Beograd', 1),
  (1, 'Vidrak (đubrarina)', 'Đubre', 'JKP Vidrak', 2),
  (1, 'Voda', 'Voda', 'JKP Vodovod Valjevo', 3),
  (1, 'SBB', 'Internet i TV', 'SBB', 4),
  (1, 'Toplana', 'Grejanje', 'JKP Toplana Valjevo', 5),
  (1, 'Mobilni telefon', 'Mobilni telefon', null, 6),
  (1, 'Održavanje zgrade', 'Održavanje zgrade', null, 7),
  (2, 'Struja', 'Struja', 'EPS AD Beograd', 1),
  (2, 'Komrad', 'Đubre', 'JKP Komrad', 2),
  (2, 'Voda', 'Voda', 'JP Vodovod Vranje', 3),
  (2, 'Telekom internet i televizija', 'Internet i TV', null, 4),
  (2, 'Mobilni telefon', 'Mobilni telefon', null, 5)
) as i(loc, name, cat, payee, sort)
join categories c on c.name = i.cat
left join payees p on p.name = i.payee;
