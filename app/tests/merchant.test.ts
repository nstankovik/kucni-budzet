import { describe, expect, it } from 'vitest'
import { cleanMerchant } from '../src/rules/merchant'

describe('cleanMerchant', () => {
  it.each([
    ['NEW YORKER 43016, Valjevo, RS', 'NEW YORKER'],
    ['15398 AU DR MAX, Valjevo, RS', 'AU DR MAX'],
    ['TOP TIM TRGOVINA\\VUKA KARADZICA 16\\VALJEVO\\14000 09 SRB', 'TOP TIM TRGOVINA'],
    ['APPLE.COM/BILL', 'APPLE.COM/BILL'],
  ])('%s → %s', (raw, clean) => {
    expect(cleanMerchant(raw)).toBe(clean)
  })
})
