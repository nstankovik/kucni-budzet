export type BillStatus = 'neplacen' | 'delimicno' | 'placen' | 'preplata'

export const STATUS_LABEL: Record<BillStatus, string> = {
  neplacen: 'Neplaćen', delimicno: 'Delimično', placen: 'Plaćen', preplata: 'Preplata',
}

/** Status iz zaduženja i plaćenog iznosa (u parama). */
export function billStatus(due: number | null, paid: number | null): BillStatus {
  if (due !== null && due < 0) return 'preplata'
  const p = paid ?? 0
  if (p <= 0) return 'neplacen'
  if (due === null || p >= due) return 'placen'
  return 'delimicno'
}
