// Pravila za nove kartice (bez pristupa bazi).
export function cardError(last4: string, existing: string[]): string | null {
  if (!/^\d{4}$/.test(last4)) return 'Unesite poslednje 4 cifre kartice.'
  if (existing.includes(last4)) return `Kartica …${last4} već postoji.`
  return null
}

/** Kartice sa izvoda kojih još nema u bazi, sa brojem stavki. */
export function unknownCards(rows: { t: { card4?: string }; card_id: number | null }[]): { last4: string; count: number }[] {
  const m = new Map<string, number>()
  for (const r of rows) if (r.t.card4 && r.card_id == null) m.set(r.t.card4, (m.get(r.t.card4) ?? 0) + 1)
  return [...m].map(([last4, count]) => ({ last4, count }))
}

