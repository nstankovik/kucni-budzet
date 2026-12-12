# Kućni budžet

Aplikacija za finansije domaćinstva (Valjevo · Vranje · Zajedničko): računi, čekovi, uvoz AIK izvoda, raspodela gotovine i izveštaj u stilu fabrike (MTD, MTD PY, kvartal, YTD). Radi na računaru i telefonu (PWA).

- `app/` — React + TypeScript (Vite). Objavljuje se na Vercel-u (Root Directory: `app`).
- `supabase/migrations/` — šema baze, pravila pristupa (RLS) i javni početni podaci.
- `dev/` — lokalni „mini Supabase“ za razvoj i testove (`npm run dev:setup`).
- `e2e/` — Playwright testovi (računar i telefon), sa izmišljenim podacima.

Lični podaci (izvodi, tabela računa, brojevi računa, lična pravila) nisu u repozitorijumu.

## Promenljive okruženja (Vercel / `app/.env.production.local`)

```
VITE_SUPABASE_URL=https://<projekat>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable ključ>
```
