import { describe, expect, it } from 'vitest'
import { billStatus } from '../src/bills/status'

describe('billStatus', () => {
  it.each([
    [444900, 444900, 'placen'],
    [1019400, 900000, 'delimicno'],
    [106700, null, 'neplacen'],
    [-129100, null, 'preplata'],
    [100000, 120000, 'placen'],
    [null, 50000, 'placen'],
    [100000, 0, 'neplacen'],
  ] as const)('zaduženje %s i plaćeno %s daju %s', (due, paid, expected) => {
    expect(billStatus(due, paid)).toBe(expected)
  })
})
