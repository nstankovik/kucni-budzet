// Kontekst pravila za testove: početna pravila iz migracije + lokalna lična pravila ako postoje (van git-a).
import { existsSync, readFileSync } from 'node:fs'
import { SEED_RULES } from '../src/rules/seedRules'
import type { RuleCtx } from '../src/rules/types'

export const CATEGORIES = [
  'Plata', 'Ostali prihodi', 'Grejanje', 'Održavanje zgrade', 'Internet i TV', 'Mobilni telefon', 'Pretplate i aplikacije', 'Struja', 'Voda',
  'Đubre', 'Hrana i domaćinstvo', 'Drogerija i kozmetika', 'Zdravlje i apoteka', 'Gorivo i parking', 'Restorani i kafići', 'Odeća i obuća',
  'Kuća, tehnika i nameštaj', 'Deca i obrazovanje', 'Prenosi članovima porodice', 'Porezi, takse, putarine', 'Registracija auta',
  'Gotovina (bankomat)', 'Čekovi (nepovezani)', 'Bankarske naknade', 'Trošak konverzije', 'Interni prenos', 'Za razvrstavanje',
]
const KIND: Record<string, string> = { Plata: 'prihod', 'Ostali prihodi': 'prihod', 'Interni prenos': 'interni', 'Gotovina (bankomat)': 'gotovina', 'Čekovi (nepovezani)': 'gotovina', 'Za razvrstavanje': 'ostalo' }
export const cat = (name: string) => CATEGORIES.indexOf(name) + 1

export function ctx(extra: Partial<RuleCtx> = {}): RuleCtx {
  let id = 1000
  return {
    categories: CATEGORIES.map((name, i) => ({ id: i + 1, name, kind: KIND[name] ?? 'opex_varijabilni' })),
    rules: SEED_RULES.map((r) => ({ id: id++, pattern: r.pattern, merchant: r.merchant, category_id: cat(r.category), location_id: r.location_id, priority: 5, source: 'seed' as const })),
    payees: [
      { id: 1, name: 'JKP Toplana Valjevo', match_pattern: 'TOPLANA', default_category_id: cat('Grejanje'), default_location_id: 1 },
      { id: 2, name: 'EPS AD Beograd', match_pattern: 'EPS AD', default_category_id: cat('Struja'), default_location_id: null },
    ],
    cards: [{ id: 1, last4: '6429', default_location_id: 1 }, { id: 2, last4: '1682', default_location_id: 2 }],
    zajednicko: 3,
    ...extra,
  }
}

const LOCAL = new URL('../../dev/seed.local.sql', import.meta.url).pathname
/** Lična pravila iz dev/seed.local.sql (plata, bankomati, prenosi osobama). */
export function localRules(): RuleCtx['rules'] {
  if (!existsSync(LOCAL)) return []
  const sql = readFileSync(LOCAL, 'utf8').split('insert into rules')[1] ?? ''
  const out: RuleCtx['rules'] = []
  let id = 5000
  for (const m of sql.matchAll(/\('((?:[^']|'')+)',\s*(?:'((?:[^']|'')*)'|null),\s*'([^']+)',\s*(\d+|null)/g)) {
    out.push({ id: id++, pattern: m[1].replace(/''/g, "'"), merchant: m[2] ?? null, category_id: cat(m[3]), location_id: m[4] === 'null' ? null : Number(m[4]), priority: 5, source: 'seed' })
  }
  return out
}
export const hasLocalRules = () => existsSync(LOCAL)
