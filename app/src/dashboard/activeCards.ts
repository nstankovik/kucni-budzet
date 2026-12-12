// Kartice za prikaz: samo one sa potrošnjom u izabranoj godini (čistiji pregled), uz karticu izabranu u filteru.
import type { Card } from '../lib/refData'

type Line = { day: string; amount: number; card_id: number | null }

export function activeCards<C extends Pick<Card, 'id'>>(cards: C[], expense: Line[], year: number, selected?: number | null): C[] {
  const y = String(year)
  const spent = new Map<number, number>()
  for (const l of expense) if (l.card_id != null && l.day.startsWith(y)) spent.set(l.card_id, (spent.get(l.card_id) ?? 0) + l.amount)
  return cards.filter((c) => (spent.get(c.id) ?? 0) !== 0 || c.id === selected)
}
