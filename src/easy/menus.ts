// Cardápio base de cada tipo de evento do App fácil: o padrão pode ser trocado em Configurações > App fácil
import { EVENT_CATALOG } from '@/lib/catalog'
import type { EasyPrefs } from '@/lib/store'

const CATS: Record<string, string[]> = {
  'Café da manhã': ['Canapés frios', 'Canapés quentes', 'Quiches', 'Sobremesas'],
  Brunch: ['Canapés frios', 'Canapés quentes', 'Quiches', 'Sobremesas'],
  'Coffee break': ['Canapés frios', 'Canapés quentes', 'Quiches', 'Sobremesas'],
  Coquetel: ['Canapés frios', 'Canapés quentes', 'Sobremesas'],
  'Happy hour': ['Canapés frios', 'Canapés quentes'],
  Churrasco: ['Pratos frios', 'Pratos quentes', 'Acompanhamentos', 'Sobremesas'],
}

export type Sel = Record<string, string[]>

/** Pratos de cada categoria do cardápio de eventos: os primeiros de cada grupo, até o máximo do grupo */
export function defaultMenu(type: string): Sel {
  const cats = CATS[type]
  const sel: Sel = {}
  for (const c of EVENT_CATALOG) if (!cats || cats.includes(c.cat)) sel[c.cat] = c.items.slice(0, c.max)
  return sel
}
export const baseMenu = (type: string, easy: EasyPrefs): Sel => structuredClone(easy.menus[type] ?? defaultMenu(type))
