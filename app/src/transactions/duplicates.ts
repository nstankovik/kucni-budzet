// Prepoznavanje ručno unetog troška koji je već na izvodu (bez pristupa bazi).
type Entry = { para: number; date: string; card_id: number | null }
type Booked = Entry & { id: number }

const DAY = 86_400_000
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY

/** exact: isti iznos, ista kartica, do 3 dana. near: ista kartica, iznos do 10 % drugačiji, do 7 dana (napojnica, evri, kasnije knjiženje). */
export function possibleDuplicates<T extends Booked>(m: Entry, booked: T[]): { exact: T[]; near: T[] } {
  const sameCard = booked.filter((b) => m.card_id == null || b.card_id === m.card_id)
  const exact = sameCard.filter((b) => b.para === m.para && days(b.date, m.date) <= 3)
  const near = sameCard
    .filter((b) => !exact.includes(b) && Math.sign(b.para) === Math.sign(m.para) && Math.abs(b.para - m.para) <= Math.abs(m.para) * 0.1 && days(b.date, m.date) <= 7)
    .sort((a, b) => Math.abs(a.para - m.para) - Math.abs(b.para - m.para) || days(a.date, m.date) - days(b.date, m.date))
  return { exact, near }
}
