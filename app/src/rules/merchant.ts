/** Čist naziv prodavca iz opisa kartične transakcije: deo pre „\“ ili „,“, bez brojeva filijala. */
export function cleanMerchant(raw: string): string {
  const head = raw.split('\\')[0].split(',')[0]
  const words = head.trim().split(/\s+/)
  while (words.length > 1 && /^\d+$/.test(words[0])) words.shift()
  while (words.length > 1 && /^\d+$/.test(words[words.length - 1])) words.pop()
  return words.join(' ')
}
