// Ícones das categorias de pratos e dos tipos de evento (v14): corte de carne, peixe, frango etc.
import { Beef, Beer, Cake, Carrot, Coffee, CookingPot, Croissant, Drumstick, Fish, Flame, Ham, Heart, IceCreamCone, Layers, Martini, Pizza, Salad, Sandwich, Soup, Snowflake, Utensils, UtensilsCrossed, Wheat, Wine } from 'lucide-react'
import type { ComponentType } from 'react'

type Ico = ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
const CAT: Record<string, Ico> = {
  'Carnes bovinas': Beef, Peixes: Fish, Aves: Drumstick, Suínos: Ham, Massas: Wheat, Panquecas: Layers, Sopas: Soup,
  'Canapés frios': Snowflake, 'Canapés quentes': Flame, 'Pratos frios': Salad, 'Pratos quentes': CookingPot, Quiches: Pizza, Acompanhamentos: Carrot, Sobremesas: IceCreamCone, Bebidas: Wine,
}
export const catIcon = (cat: string): Ico => CAT[cat] ?? Utensils
export function CatIcon({ cat, size = 20, className = '', strokeWidth = 1.7 }: { cat: string; size?: number; className?: string; strokeWidth?: number }) {
  const I = catIcon(cat)
  return <I size={size} strokeWidth={strokeWidth} className={className} />
}
/** Tipos de evento / cardápios */
export const MENU_ICONS: Record<string, Ico> = {
  'Café da manhã': Coffee, Brunch: Croissant, 'Coffee break': Sandwich, Almoço: UtensilsCrossed, Jantar: Wine, Coquetel: Martini,
  'Happy hour': Beer, Aniversário: Cake, Casamento: Heart, Churrasco: Flame, Feijoada: Soup,
}
export const menuIcon = (t: string): Ico => MENU_ICONS[t] ?? UtensilsCrossed
