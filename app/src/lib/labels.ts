import type { Card } from './refData'
export const cardLabel = (c: Pick<Card, 'brand' | 'last4'>) => `${c.brand} …${c.last4}`
export const EXPENSE_EXCLUDED = ['prihod', 'interni']
