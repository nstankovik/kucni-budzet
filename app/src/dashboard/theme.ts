// Kategorijska paleta (dataviz referenca, provereno validatorom za svetli režim); boja prati entitet, ne rang.
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
export const LOCATION_COLOR: Record<number, string> = { 1: SERIES[0], 2: SERIES[1], 3: SERIES[2] }
export const GROUP_COLOR: Record<string, string> = {
  opex_fiksni: SERIES[0], opex_varijabilni: SERIES[1], povremeni: SERIES[2], gotovina: SERIES[3], bankarski: SERIES[4], ostalo: SERIES[5],
}
export const GRID = '#e2e8f0'
export const AXIS = '#64748b'
