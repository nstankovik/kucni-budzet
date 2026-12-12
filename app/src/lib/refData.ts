import { supabase } from './supabase'
import { must, useAsync } from './useAsync'

export type Location = { id: number; code: string; name: string }
export type Category = { id: number; name: string; grp: string; kind: string }
export type Card = { id: number; last4: string; brand: string; holder_name: string; default_location_id: number | null }

export const KIND_LABEL: Record<string, string> = {
  prihod: 'Prihod', opex_fiksni: 'Fiksni OPEX', opex_varijabilni: 'Varijabilni OPEX', povremeni: 'Povremeni',
  gotovina: 'Gotovina i nepoznato', bankarski: 'Bankarski troškovi', interni: 'Interno', ostalo: 'Ostalo',
}

export async function loadRefData() {
  const [locations, categories, cards] = await Promise.all([
    supabase.from('locations').select('id, code, name').order('id').then(must),
    supabase.from('categories').select('id, name, grp, kind').order('name').then(must),
    supabase.from('cards').select('id, last4, brand, holder_name, default_location_id').order('last4').then(must),
  ])
  return { locations: locations as Location[], categories: categories as Category[], cards: cards as Card[] }
}

export function useRefData() {
  return useAsync(loadRefData, [])
}
