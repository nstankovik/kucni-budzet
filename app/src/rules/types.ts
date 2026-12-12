export type Rule = { id: number; pattern: string; merchant: string | null; category_id: number | null; location_id: number | null; priority: number; source: 'seed' | 'user' }
export type PayeeRef = { id: number; name: string; match_pattern: string | null; default_category_id: number | null; default_location_id: number | null }
export type RuleCtx = {
  rules: Rule[]
  payees: PayeeRef[]
  categories: { id: number; name: string; kind: string }[]
  cards: { id: number; last4: string; default_location_id: number | null }[]
  zajednicko: number
}
