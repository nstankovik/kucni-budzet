-- 0010: račun se sam vezuje za stavku ček liste (lokacija + kategorija; više stavki → isti primalac, pa redosled).
create function assign_checklist_item() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.checklist_item_id is null or (tg_op = 'UPDATE' and (new.location_id, new.category_id, new.payee_id) is distinct from (old.location_id, old.category_id, old.payee_id)
       and new.checklist_item_id is not distinct from old.checklist_item_id) then
    new.checklist_item_id := (
      select i.id from checklist_items i
      where i.deleted_at is null and i.location_id = new.location_id and i.category_id = new.category_id
      order by (i.payee_id is not distinct from new.payee_id) desc, (i.payee_id is null) desc, i.sort, i.id
      limit 1);
  end if;
  return new;
end $$;
revoke execute on function assign_checklist_item() from authenticated, anon, public;
create trigger bills_checklist_item before insert or update on bills for each row execute function assign_checklist_item();

-- Postojeći računi bez stavke.
update bills set checklist_item_id = null where checklist_item_id is null and deleted_at is null;
