# Provera posle objavljivanja (ručno, ~10 min)

1. Supabase → Authentication → Sign-ups **isključen**; korisnici negovan i jasmina napravljeni ručno.
2. Supabase → SQL: `select relname from pg_class where relkind='r' and relnamespace='public'::regnamespace and not relrowsecurity;` → **0 redova**.
3. Otvori adresu aplikacije u privatnom prozoru: vidi se samo „Prijava“; `/rest/v1/transactions` sa anon ključem vraća `[]` ili 401.
4. Prijava Negovan → uključivanje dvostepene prijave (QR) → Početna.
5. Prijava Jasmina na telefonu → nema Prihoda, Izvoda ni stanja; vidi rashode.
6. Uvoz jednog izvoda → Zbir ✓ → Potvrdi → Početna pokazuje MTD/YTD.
7. Telefon: „Dodaj na početni ekran“ → aplikacija se otvara preko celog ekrana.
8. Rezervna kopija: izvoz podataka na MEGA (ručno, jednom mesečno).
