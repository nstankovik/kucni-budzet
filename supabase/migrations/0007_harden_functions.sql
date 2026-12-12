-- 0007: interne funkcije okidača ne mogu se pozivati preko API-ja; fiksna putanja pretrage (Supabase savetnik 0011, 0029).
alter function guard_restore() set search_path = public;
revoke execute on function audit(), check_split_sum(), clear_splits_on_class(), fill_coverage(), handle_new_user(), set_actor(), guard_restore()
  from authenticated, anon, public;
