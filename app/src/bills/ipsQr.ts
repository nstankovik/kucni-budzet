// NBS IPS QR kod sa računa (standard „IPS QR kod za plaćanje“): K:PR|V:01|C:1|R:…|N:…|I:RSD…|SF:…|S:…|RO:…
export type IpsPayment = {
  account: string; name: string; address: string | null; para: number | null; currency: string
  paymentCode: string | null; purpose: string | null; model: string | null; reference: string | null
}

/** Broj računa kao 18 cifara: banka (3) + partija (13, dopunjena nulama) + kontrolni broj (2). */
export function accountDigits(s: string): string {
  const m = s.replace(/\s/g, '').match(/^(\d{3})-?(\d{1,13})-?(\d{2})$/)
  return m ? m[1] + m[2].padStart(13, '0') + m[3] : s.replace(/\D/g, '')
}
export const formatAccount = (d: string) => (d.length === 18 ? `${d.slice(0, 3)}-${d.slice(3, 16)}-${d.slice(16)}` : d)

export function parseIpsQr(text: string): IpsPayment | null {
  const fields = new Map<string, string>()
  for (const part of text.trim().split('|')) {
    const i = part.indexOf(':')
    if (i > 0) fields.set(part.slice(0, i).trim().toUpperCase(), part.slice(i + 1))
  }
  if (fields.get('K') !== 'PR' || !fields.get('R')) return null
  const [name, ...addr] = (fields.get('N') ?? '').split(/\r?\n/)
  const amount = fields.get('I')?.match(/^([A-Z]{3})(\d+)(?:,(\d{0,2}))?$/)
  const ro = fields.get('RO')?.trim() || null
  const model = ro && /^(97|00|11|22)/.test(ro) && ro.length > 2 ? ro.slice(0, 2) : null
  return {
    account: accountDigits(fields.get('R')!),
    name: name.trim(), address: addr.join(', ').trim() || null,
    para: amount ? Number(amount[2]) * 100 + Number((amount[3] ?? '').padEnd(2, '0')) : null,
    currency: amount?.[1] ?? 'RSD',
    paymentCode: fields.get('SF') ?? null, purpose: fields.get('S')?.trim() || null,
    model, reference: ro ? (model ? ro.slice(2) : ro) : null,
  }
}

/** Mesec obračuna iz svrhe plaćanja: „11/2031“, „03.2030“, „7/31“ → YYYY-MM. */
export function monthFromText(s: string | null | undefined): string | null {
  const m = s?.match(/(?:^|\D)(0?[1-9]|1[0-2])[./-](20\d{2}|\d{2})(?!\d)/)
  if (!m) return null
  const y = m[2].length === 2 ? `20${m[2]}` : m[2]
  return `${y}-${m[1].padStart(2, '0')}`
}
