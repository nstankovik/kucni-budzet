import { describe, expect, it } from 'vitest'
import { linkBills, type LinkBill, type LinkTx } from '../src/import-excel/linkBills'

const bill = (o: Partial<LinkBill>): LinkBill => ({ key: 'b', category_id: 8, payee_id: null, para: 353800, date: '2026-03-14', ...o })
const tx = (o: Partial<LinkTx>): LinkTx => ({ id: 1, category_id: 8, payee_id: null, para: -353826, date: '2026-03-15', ...o })

describe('linkBills', () => {
  it('povezuje račun sa uplatom iste kategorije u granici od 1 RSD i 20 dana', () => {
    expect(linkBills([bill({})], [tx({})])).toEqual(new Map([['b', 1]]))
  })

  it('ne povezuje kada je razlika veća od 1 RSD ili 20 dana', () => {
    expect(linkBills([bill({})], [tx({ para: -360000 })]).size).toBe(0)
    expect(linkBills([bill({})], [tx({ date: '2026-05-01' })]).size).toBe(0)
  })

  it('ne povezuje drugu kategoriju osim kada se primalac poklapa', () => {
    expect(linkBills([bill({})], [tx({ category_id: 99 })]).size).toBe(0)
    expect(linkBills([bill({ payee_id: 7 })], [tx({ category_id: 99, payee_id: 7 })])).toEqual(new Map([['b', 1]]))
  })

  it('ostavlja nepovezan račun kada ima više kandidata', () => {
    expect(linkBills([bill({})], [tx({ id: 1 }), tx({ id: 2 })]).size).toBe(0)
  })

  it('jednu uplatu dodeljuje samo jednom računu', () => {
    const r = linkBills([bill({ key: 'a' }), bill({ key: 'b', date: '2026-03-20' })], [tx({ id: 5 })])
    expect([...r.values()]).toEqual([5])
  })
})

describe('linkBills po pozivu na broj', () => {
  it('povezuje račun sa uplatom koja nosi istu referencu, bez obzira na kategoriju', () => {
    const r = linkBills([bill({ ref: '1000169926249788673', category_id: 5 })], [tx({ id: 9, category_id: 77, date: '2026-04-25', text: 'EPS Referenca 1000169926249788673' })])
    expect(r).toEqual(new Map([['b', 9]]))
  })
  it('referenca ima prednost kada iznos ima više kandidata', () => {
    const r = linkBills([bill({ ref: '4455667788' })], [tx({ id: 1 }), tx({ id: 2, text: 'poziv 4455667788' })])
    expect(r).toEqual(new Map([['b', 2]]))
  })
})
