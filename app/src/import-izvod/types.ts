export type TxKind = 'kartica' | 'nalog' | 'cek' | 'naknada' | 'konverzija' | 'ostalo'

export type ParsedTxn = {
  rb: number
  date: string          // datum knjiženja / valute (YYYY-MM-DD)
  processed?: string    // datum obrade
  para: number          // + priliv, − odliv, u valuti računa
  paraRsd: number       // iznos u RSD (za devizni: protivvrednost sa izvoda)
  kind: TxKind
  card4?: string
  nalog?: string
  chequeNumber?: string
  counterparty?: string
  description?: string
  dedupeKey: string
}

export type ParsedStatement = {
  kind: 'dinarski' | 'devizni'
  number: number
  from: string
  to: string
  account: string
  currency: 'RSD' | 'EUR'
  opening: number
  closing: number
  txns: ParsedTxn[]
  outstandingCheques: { issuedOn: string; number: string }[]
}
